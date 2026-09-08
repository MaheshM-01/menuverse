"""
Sentiment Analyzer — TextBlob + Rule-Based Enhancement.

Analyzes customer review sentiment for restaurant-specific context.
Handles Indian English, Hinglish, and common Tamil/Hindi expressions.

Algorithm: TextBlob polarity + domain-specific rule boosts
Target: Accuracy > 88%
"""

import logging
import re
from decimal import Decimal
from typing import Any

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Restaurant-Specific Lexicon Boosts
# ---------------------------------------------------------------------------
POSITIVE_PHRASES = {
    "excellent food": 0.4,
    "amazing taste": 0.4,
    "best biryani": 0.5,
    "loved it": 0.3,
    "must visit": 0.4,
    "worth every penny": 0.3,
    "finger licking": 0.4,
    "mouthwatering": 0.4,
    "super tasty": 0.4,
    "fresh food": 0.3,
    "quick service": 0.3,
    "friendly staff": 0.3,
    "cozy ambiance": 0.3,
    "great value": 0.3,
    "will come again": 0.4,
    "highly recommend": 0.4,
    "nalla iruku": 0.4,        # Tamil: "It's good"
    "romba nalla": 0.5,        # Tamil: "Very good"
    "bahut accha": 0.4,        # Hindi: "Very good"
    "mast hai": 0.4,           # Hindi: "It's great"
}

NEGATIVE_PHRASES = {
    "cold food": -0.4,
    "too spicy": -0.2,
    "not fresh": -0.4,
    "overpriced": -0.3,
    "rude staff": -0.5,
    "slow service": -0.4,
    "long wait": -0.3,
    "stale food": -0.5,
    "bad taste": -0.4,
    "never again": -0.5,
    "waste of money": -0.5,
    "food poisoning": -0.5,
    "hair in food": -0.5,
    "dirty": -0.4,
    "unhygienic": -0.5,
    "mokka": -0.3,             # Tamil: "Bad/boring"
    "worst": -0.5,
    "bekaar": -0.4,            # Hindi: "Useless"
}

# Aspect categories for topic extraction
ASPECT_KEYWORDS = {
    "food_quality": ["food", "taste", "flavor", "spicy", "fresh", "stale", "delicious", "bland"],
    "service": ["service", "staff", "waiter", "rude", "friendly", "slow", "fast", "quick"],
    "ambiance": ["ambiance", "atmosphere", "decor", "music", "clean", "dirty", "cozy"],
    "value": ["price", "expensive", "cheap", "value", "worth", "overpriced", "affordable"],
    "wait_time": ["wait", "waiting", "time", "delayed", "quick", "fast", "slow", "late"],
    "hygiene": ["clean", "dirty", "hygiene", "hygienic", "unhygienic", "wash", "hair"],
}


class SentimentAnalyzer:
    """
    Restaurant review sentiment analyzer.
    
    Combines TextBlob polarity with domain-specific lexicon boosts
    for Indian restaurant review context.
    """

    def __init__(self):
        self._textblob_available = False
        try:
            from textblob import TextBlob
            self._textblob_available = True
        except ImportError:
            logger.warning("TextBlob not available, using pure rule-based sentiment")

    def analyze(self, text: str, rating: int | None = None) -> dict:
        """
        Analyze sentiment of a review text.
        
        Args:
            text: Review text
            rating: Star rating (1-5) for calibration
            
        Returns:
            {sentiment, confidence, polarity, topics, key_phrases}
        """
        text_lower = text.lower().strip()
        if not text_lower:
            return self._empty_result()

        # 1. Base polarity from TextBlob
        base_polarity = self._get_textblob_polarity(text)

        # 2. Domain-specific boosts
        boost = 0.0
        matched_phrases = []

        for phrase, score in POSITIVE_PHRASES.items():
            if phrase in text_lower:
                boost += score
                matched_phrases.append(phrase)

        for phrase, score in NEGATIVE_PHRASES.items():
            if phrase in text_lower:
                boost += score  # Already negative
                matched_phrases.append(phrase)

        # 3. Rating calibration
        rating_adj = 0.0
        if rating is not None:
            if rating >= 4:
                rating_adj = 0.2
            elif rating <= 2:
                rating_adj = -0.2

        # 4. Final polarity (clamped to -1..1)
        final_polarity = max(-1.0, min(1.0, base_polarity + boost + rating_adj))

        # 5. Determine sentiment
        if final_polarity > 0.15:
            sentiment = "POSITIVE"
        elif final_polarity < -0.15:
            sentiment = "NEGATIVE"
        else:
            sentiment = "NEUTRAL"

        # Check for mixed sentiment
        has_positive = any(p in text_lower for p in list(POSITIVE_PHRASES.keys())[:10])
        has_negative = any(p in text_lower for p in list(NEGATIVE_PHRASES.keys())[:10])
        if has_positive and has_negative:
            sentiment = "MIXED"

        # 6. Confidence
        confidence = min(0.99, abs(final_polarity) * 0.8 + 0.3)

        # 7. Topic extraction
        topics = self._extract_topics(text_lower, final_polarity)

        # 8. Key phrases
        key_phrases = matched_phrases[:5]

        # 9. Language detection (basic)
        language = self._detect_language(text_lower)

        return {
            "sentiment": sentiment,
            "sentiment_confidence": round(confidence, 3),
            "textblob_polarity": round(base_polarity, 3),
            "final_polarity": round(final_polarity, 3),
            "topics": topics,
            "key_phrases": key_phrases,
            "language_detected": language,
        }

    def _get_textblob_polarity(self, text: str) -> float:
        """Get polarity from TextBlob."""
        if self._textblob_available:
            try:
                from textblob import TextBlob
                blob = TextBlob(text)
                return float(blob.sentiment.polarity)
            except Exception:
                pass
        # Rule-based fallback
        return 0.0

    def _extract_topics(self, text: str, polarity: float) -> list[dict]:
        """Extract mentioned topics/aspects."""
        topics = []
        for topic, keywords in ASPECT_KEYWORDS.items():
            matches = [kw for kw in keywords if kw in text]
            if matches:
                # Determine topic-level sentiment
                topic_sentiment = "POSITIVE" if polarity > 0.1 else "NEGATIVE" if polarity < -0.1 else "NEUTRAL"
                topics.append({
                    "topic": topic,
                    "keywords_found": matches,
                    "sentiment": topic_sentiment,
                    "score": round(abs(polarity), 3),
                })
        return topics

    def _detect_language(self, text: str) -> str:
        """Basic language detection for Indian languages."""
        tamil_indicators = ["nalla", "romba", "seri", "iruku", "sapadu", "mokka"]
        hindi_indicators = ["accha", "bahut", "mast", "bekaar", "khaana", "paani"]

        if any(w in text for w in tamil_indicators):
            return "ta"
        if any(w in text for w in hindi_indicators):
            return "hi"
        return "en"

    def _empty_result(self) -> dict:
        return {
            "sentiment": "NEUTRAL",
            "sentiment_confidence": 0.0,
            "textblob_polarity": 0.0,
            "final_polarity": 0.0,
            "topics": [],
            "key_phrases": [],
            "language_detected": "en",
        }

    def batch_analyze(self, reviews: list[dict]) -> dict:
        """
        Analyze multiple reviews and return aggregate stats.
        
        Returns overall sentiment distribution + trending topics.
        """
        results = []
        sentiment_counts = {"POSITIVE": 0, "NEGATIVE": 0, "NEUTRAL": 0, "MIXED": 0}
        all_topics: dict[str, list[float]] = {}

        for review in reviews:
            analysis = self.analyze(
                text=review.get("comment", ""),
                rating=review.get("rating"),
            )
            results.append(analysis)
            sentiment_counts[analysis["sentiment"]] += 1

            for topic in analysis["topics"]:
                name = topic["topic"]
                if name not in all_topics:
                    all_topics[name] = []
                score = topic["score"] if topic["sentiment"] == "POSITIVE" else -topic["score"]
                all_topics[name].append(score)

        total = len(reviews) or 1
        topic_summary = []
        for name, scores in all_topics.items():
            avg_score = sum(scores) / len(scores)
            topic_summary.append({
                "topic": name,
                "mentions": len(scores),
                "avg_sentiment_score": round(avg_score, 3),
                "trending": "UP" if avg_score > 0.1 else "DOWN" if avg_score < -0.1 else "STABLE",
            })
        topic_summary.sort(key=lambda x: x["mentions"], reverse=True)

        return {
            "total_reviews": total,
            "sentiment_distribution": {
                k: {"count": v, "percentage": round(v / total * 100, 1)}
                for k, v in sentiment_counts.items()
            },
            "topic_insights": topic_summary,
            "overall_score": round(
                (sentiment_counts["POSITIVE"] * 5 + sentiment_counts["NEUTRAL"] * 3 + sentiment_counts["NEGATIVE"] * 1)
                / total, 1
            ),
        }
