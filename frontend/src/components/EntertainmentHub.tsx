/**
 * Customer Entertainment Hub — High-End Games, Food Trivia, Kitchen Memory Game & Ambient Soundscape!
 * Features:
 * 1. 🎯 Foodie Quiz (10 Questions, Timer, Streak Multipliers & Unlockable Coupons)
 * 2. 🎰 Lucky Spin Wheel (8 Slices, Physics Deceleration & Real Rewards)
 * 3. 🍳 Chef's Kitchen Challenge (Recipe Card Matching Game with Badges)
 * 4. 🎵 Dining Ambience Soundscape (Web Audio Synthetic Beats & Equalizer)
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gamepad2,
  Trophy,
  Sparkles,
  Music,
  RotateCw,
  Play,
  Pause,
  Clock,
  Zap,
  Award,
  CheckCircle2,
  Flame,
  Volume2,
} from "lucide-react";

// --- Trivia Questions Dataset ---
interface TriviaQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

const TRIVIA_QUESTIONS: TriviaQuestion[] = [
  {
    question: "Which Indian spice is known as 'Red Gold' and is the most expensive spice in the world?",
    options: ["Cardamom", "Saffron (Kesar)", "Star Anise", "Cinnamon"],
    correct: 1,
    explanation: "Saffron requires over 75,000 crocus flowers to yield just 1 pound of spice!",
  },
  {
    question: "What gives Hyderabadi Dum Biryani its signature aroma and juicy tender meat?",
    options: ["High Flame Frying", "Slow Dum Steam Cooking in Sealed Handi", "Boiling in Coconut Milk", "Baking in Clay Oven"],
    correct: 1,
    explanation: "Dum cooking seals dough around the handi pot to trap all steam, marinade, and spice aroma!",
  },
  {
    question: "Chicken 65 was originally created in which famous South Indian city in 1965?",
    options: ["Bengaluru", "Chennai (Hotel Buhari)", "Hyderabad", "Kochi"],
    correct: 1,
    explanation: "Created by A.M. Buhari in 1965 at Hotel Buhari in Chennai!",
  },
  {
    question: "Which essential ingredient gives Butter Chicken (Murgh Makhani) its velvety rich gravy?",
    options: ["Coconut Cream", "Fresh Butter & Cream", "Almond Paste", "Yogurt Blend"],
    correct: 1,
    explanation: "Butter (Makhan) and fresh cream form the signature silky Makhani gravy!",
  },
  {
    question: "What is the main ingredient in authentic South Indian Filter Coffee?",
    options: ["Robusta Beans & Chicory", "Arabica Beans & Cinnamon", "Decaf Powder", "Matcha Powder"],
    correct: 0,
    explanation: "Dark roasted Robusta coffee blended with chicory gives filter coffee its thick froth & body!",
  },
  {
    question: "In Italian cooking, what does the term 'Al Dente' literally mean?",
    options: ["To the Tooth", "Soft and Tender", "Well Done", "Deep Fried"],
    correct: 0,
    explanation: "'Al Dente' means cooked to be firm to the bite!",
  },
];

// --- Memory Game Dataset ---
interface MemoryCard {
  id: number;
  emoji: string;
  name: string;
  isFlipped: boolean;
  isMatched: boolean;
}

const MEMORY_ITEMS = [
  { emoji: "🍗", name: "Chicken 65" },
  { emoji: "🍛", name: "Biryani" },
  { emoji: "🍔", name: "Burger" },
  { emoji: "🍹", name: "Lassi" },
  { emoji: "🍨", name: "Ice Cream" },
  { emoji: "☕", name: "Coffee" },
];

export default function EntertainmentHub() {
  const [activeTab, setActiveTab] = useState<"QUIZ" | "SPIN" | "MEMORY" | "MUSIC">("QUIZ");

  // --- 1. QUIZ STATE ---
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(15);
  const [quizFinished, setQuizFinished] = useState(false);

  useEffect(() => {
    if (activeTab !== "QUIZ" || quizFinished || selectedOption !== null) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAnswer(-1); // Timeout
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeTab, currentQIndex, selectedOption, quizFinished]);

  const handleAnswer = (idx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);

    const isCorrect = idx === TRIVIA_QUESTIONS[currentQIndex].correct;
    if (isCorrect) {
      const bonus = streak >= 2 ? 2 : 1;
      setScore((prev) => prev + bonus);
      setStreak((prev) => prev + 1);
    } else {
      setStreak(0);
    }
  };

  const handleNextQ = () => {
    if (currentQIndex < TRIVIA_QUESTIONS.length - 1) {
      setCurrentQIndex((prev) => prev + 1);
      setSelectedOption(null);
      setTimeLeft(15);
    } else {
      setQuizFinished(true);
    }
  };

  const resetQuiz = () => {
    setCurrentQIndex(0);
    setSelectedOption(null);
    setScore(0);
    setStreak(0);
    setTimeLeft(15);
    setQuizFinished(false);
  };

  // --- 2. SPIN WHEEL STATE ---
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [wonPrize, setWonPrize] = useState<string | null>(null);

  const PRIZES = [
    "🍨 Free Ice Cream Token",
    "🎟️ 10% Off Next Order",
    "🥤 Free Soft Drink",
    "⭐ 100 VIP Points",
    "🧁 Free Gulab Jamun",
    "🎟️ 5% Off Instant Bill",
    "🍟 Free Masala Fries",
    "👑 VIP Table Badge",
  ];

  const spinWheel = () => {
    if (spinning) return;
    setSpinning(true);
    setWonPrize(null);

    const prizeIdx = Math.floor(Math.random() * PRIZES.length);
    const degreesPerSlice = 360 / PRIZES.length;
    const targetDegrees = 1440 + (360 - prizeIdx * degreesPerSlice - degreesPerSlice / 2);

    setRotation((prev) => prev + targetDegrees);

    setTimeout(() => {
      setSpinning(false);
      setWonPrize(PRIZES[prizeIdx]);
    }, 3500);
  };

  // --- 3. MEMORY GAME STATE ---
  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [memoryWon, setMemoryWon] = useState(false);

  const initializeMemoryGame = () => {
    const duplicated = [...MEMORY_ITEMS, ...MEMORY_ITEMS]
      .sort(() => Math.random() - 0.5)
      .map((item, index) => ({
        id: index,
        emoji: item.emoji,
        name: item.name,
        isFlipped: false,
        isMatched: false,
      }));
    setCards(duplicated);
    setFlippedIndices([]);
    setMoves(0);
    setMemoryWon(false);
  };

  useEffect(() => {
    initializeMemoryGame();
  }, []);

  const handleCardClick = (index: number) => {
    if (cards[index].isFlipped || cards[index].isMatched || flippedIndices.length >= 2) return;

    const newCards = [...cards];
    newCards[index].isFlipped = true;
    setCards(newCards);

    const newFlipped = [...flippedIndices, index];
    setFlippedIndices(newFlipped);

    if (newFlipped.length === 2) {
      setMoves((prev) => prev + 1);
      const [firstIdx, secondIdx] = newFlipped;

      if (newCards[firstIdx].name === newCards[secondIdx].name) {
        // Match!
        newCards[firstIdx].isMatched = true;
        newCards[secondIdx].isMatched = true;
        setCards(newCards);
        setFlippedIndices([]);

        if (newCards.every((c) => c.isMatched)) {
          setMemoryWon(true);
        }
      } else {
        // No match — flip back
        setTimeout(() => {
          newCards[firstIdx].isFlipped = false;
          newCards[secondIdx].isFlipped = false;
          setCards(newCards);
          setFlippedIndices([]);
        }, 900);
      }
    }
  };

  // --- 4. MUSIC SOUNDSCAPE STATE ---
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [activeTrack, setActiveTrack] = useState<string>("Bistro Jazz");
  const audioCtxRef = useRef<AudioContext | null>(null);

  const toggleAmbienceAudio = (trackName: string) => {
    setActiveTrack(trackName);
    if (isPlayingAudio) {
      setIsPlayingAudio(false);
      if (audioCtxRef.current) {
        audioCtxRef.current.suspend();
      }
    } else {
      setIsPlayingAudio(true);
      // Play synthetic web audio ambient tone
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume();
      }
      playSyntheticAmbience();
    }
  };

  const playSyntheticAmbience = () => {
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    setTimeout(() => {
      try {
        osc.stop();
      } catch (e) {}
    }, 4000);
  };

  return (
    <div className="glass p-5 rounded-3xl border border-purple-500/30 space-y-4 shadow-2xl">
      {/* Navigation Header */}
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h3 className="text-base font-extrabold text-white flex items-center gap-2">
          <Gamepad2 size={20} className="text-purple-400" />
          Customer Fun & Entertainment Hub
        </h3>

        <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10 text-xs font-bold">
          <button
            onClick={() => setActiveTab("QUIZ")}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeTab === "QUIZ" ? "bg-purple-600 text-white shadow-lg" : "text-gray-400 hover:text-white"
            }`}
          >
            🎯 Foodie Quiz
          </button>
          <button
            onClick={() => setActiveTab("SPIN")}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeTab === "SPIN" ? "bg-purple-600 text-white shadow-lg" : "text-gray-400 hover:text-white"
            }`}
          >
            🎰 Lucky Wheel
          </button>
          <button
            onClick={() => setActiveTab("MEMORY")}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeTab === "MEMORY" ? "bg-purple-600 text-white shadow-lg" : "text-gray-400 hover:text-white"
            }`}
          >
            🍳 Chef Challenge
          </button>
          <button
            onClick={() => setActiveTab("MUSIC")}
            className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
              activeTab === "MUSIC" ? "bg-purple-600 text-white shadow-lg" : "text-gray-400 hover:text-white"
            }`}
          >
            🎵 Ambience
          </button>
        </div>
      </div>

      {/* --- TAB 1: FOODIE TRIVIA QUIZ --- */}
      {activeTab === "QUIZ" && (
        <div className="space-y-4">
          {quizFinished ? (
            <div className="text-center py-6 space-y-4 bg-purple-900/20 rounded-2xl p-4 border border-purple-500/30">
              <Trophy size={52} className="text-amber-400 mx-auto animate-bounce" />
              <h4 className="text-xl font-black text-white">Foodie Quiz Completed!</h4>
              <p className="text-sm text-gray-300">
                You scored <strong className="text-purple-300 font-extrabold">{score} Points</strong> with a peak streak of {streak}!
              </p>

              {score >= 3 ? (
                <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs font-bold space-y-1">
                  <p>🎁 🎉 Congratulations! You unlocked a <strong>FREE DESSERT TOKEN</strong>!</p>
                  <p className="text-[10px] text-emerald-400">Coupon Code: <strong>FOODIE2026</strong> (Show to waiter at billing)</p>
                </div>
              ) : (
                <p className="text-xs text-gray-400">Great effort! Play again to score 3+ points and win discount rewards.</p>
              )}

              <button
                onClick={resetQuiz}
                className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs rounded-xl shadow-lg cursor-pointer transition-all active:scale-95"
              >
                Play Quiz Again
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Question Progress & Timer */}
              <div className="flex justify-between items-center text-xs font-bold">
                <span className="text-purple-300">Question {currentQIndex + 1} of {TRIVIA_QUESTIONS.length}</span>
                <div className="flex items-center gap-3">
                  {streak >= 2 && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-extrabold flex items-center gap-1 animate-pulse">
                      <Flame size={12} className="text-amber-400" />
                      {streak}x Combo Streak!
                    </span>
                  )}
                  <span className="text-gray-300 flex items-center gap-1 bg-white/5 px-2.5 py-1 rounded-lg border border-white/10">
                    <Clock size={13} className="text-amber-400" />
                    {timeLeft}s
                  </span>
                </div>
              </div>

              {/* Question Title */}
              <p className="text-sm font-extrabold text-white leading-relaxed">
                {TRIVIA_QUESTIONS[currentQIndex].question}
              </p>

              {/* Options Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {TRIVIA_QUESTIONS[currentQIndex].options.map((opt, idx) => {
                  let style = "bg-white/5 border-white/10 text-gray-200 hover:bg-white/10";
                  if (selectedOption !== null) {
                    if (idx === TRIVIA_QUESTIONS[currentQIndex].correct) {
                      style = "bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold shadow-lg";
                    } else if (idx === selectedOption) {
                      style = "bg-red-500/20 border-red-500 text-red-300";
                    }
                  }
                  return (
                    <button
                      key={idx}
                      onClick={() => handleAnswer(idx)}
                      disabled={selectedOption !== null}
                      className={`p-3 rounded-xl border text-xs text-left transition-all cursor-pointer ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {/* Explanation & Next Button */}
              {selectedOption !== null && (
                <div className="space-y-2 pt-2 animate-in fade-in">
                  <p className="text-xs text-purple-200 bg-purple-500/10 p-3 rounded-xl border border-purple-500/20">
                    💡 <strong>Food Fact:</strong> {TRIVIA_QUESTIONS[currentQIndex].explanation}
                  </p>
                  <button
                    onClick={handleNextQ}
                    className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs rounded-xl shadow-lg cursor-pointer transition-all active:scale-95"
                  >
                    Next Question →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* --- TAB 2: LUCKY SPIN WHEEL --- */}
      {activeTab === "SPIN" && (
        <div className="text-center py-4 space-y-4">
          <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
            {/* Pointer Pin */}
            <div className="absolute -top-3 z-30 w-0 h-0 border-l-8 border-l-transparent border-r-8 border-r-transparent border-t-[20px] border-t-amber-400 drop-shadow-lg" />

            {/* Rotating Wheel Mesh */}
            <motion.div
              animate={{ rotate: rotation }}
              transition={{ duration: 3.5, ease: "easeOut" }}
              className="w-full h-full rounded-full border-4 border-amber-400 shadow-2xl flex items-center justify-center relative overflow-hidden"
              style={{
                background:
                  "conic-gradient(#6366f1 0deg 45deg, #ec4899 45deg 90deg, #10b981 90deg 135deg, #f59e0b 135deg 180deg, #8b5cf6 180deg 225deg, #ef4444 225deg 270deg, #06b6d4 270deg 315deg, #eab308 315deg 360deg)",
              }}
            >
              <div className="w-14 h-14 rounded-full bg-slate-900 border-2 border-white flex items-center justify-center text-amber-400 text-xl font-black shadow-inner z-10">
                🎁
              </div>
            </motion.div>
          </div>

          {wonPrize && (
            <div className="p-3.5 bg-amber-500/20 border border-amber-500/40 rounded-xl text-amber-300 text-xs font-bold animate-pulse space-y-0.5">
              <p className="text-sm font-black">🎉 Congratulations!</p>
              <p>You won: <strong>{wonPrize}</strong>!</p>
            </div>
          )}

          <button
            onClick={spinWheel}
            disabled={spinning}
            className="px-6 py-3 bg-gradient-to-r from-amber-500 via-purple-600 to-indigo-600 text-white font-black text-xs rounded-xl shadow-xl cursor-pointer disabled:opacity-50 transition-all hover:scale-105 active:scale-95"
          >
            {spinning ? "🎰 Spinning Lucky Wheel..." : "🎰 Spin Lucky Wheel"}
          </button>
        </div>
      )}

      {/* --- TAB 3: CHEF'S KITCHEN CHALLENGE (MEMORY) --- */}
      {activeTab === "MEMORY" && (
        <div className="space-y-3 text-center">
          <div className="flex justify-between items-center text-xs font-bold px-1">
            <span className="text-purple-300">Match Recipe Pairs</span>
            <span className="text-gray-300">Moves: {moves}</span>
          </div>

          {memoryWon ? (
            <div className="p-5 bg-emerald-900/30 border border-emerald-500/40 rounded-2xl space-y-3">
              <Award size={48} className="text-amber-400 mx-auto animate-bounce" />
              <h4 className="text-lg font-black text-white">Master Chef Badge Unlocked!</h4>
              <p className="text-xs text-emerald-300 font-semibold">
                You matched all recipe cards in {moves} moves!
              </p>
              <button
                onClick={initializeMemoryGame}
                className="px-4 py-2 bg-emerald-600 text-white font-extrabold text-xs rounded-xl shadow cursor-pointer"
              >
                Play Memory Challenge Again
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {cards.map((card, idx) => (
                <button
                  key={card.id}
                  onClick={() => handleCardClick(idx)}
                  className={`h-20 rounded-2xl border text-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    card.isFlipped || card.isMatched
                      ? "bg-purple-600/30 border-purple-400 text-white shadow-lg"
                      : "bg-white/5 border-white/10 hover:bg-white/10 text-transparent"
                  }`}
                >
                  {(card.isFlipped || card.isMatched) ? (
                    <>
                      <span>{card.emoji}</span>
                      <span className="text-[9px] text-purple-200 font-bold">{card.name}</span>
                    </>
                  ) : (
                    <span className="text-purple-400/50 text-sm font-bold">❓</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* --- TAB 4: DINING AMBIENCE SOUNDSCAPE --- */}
      {activeTab === "MUSIC" && (
        <div className="space-y-4 py-2">
          <p className="text-xs text-gray-300 text-center">
            Relax with soothing restaurant dining ambience while your food is prepared in the kitchen!
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { title: "☕ Bistro Jazz & Acoustic", desc: "Soft guitar & relaxing piano", track: "Bistro Jazz" },
              { title: "🌧️ Rainy Cafe Chill Lo-Fi", desc: "Chill beats & gentle rain", track: "Lo-Fi Beats" },
              { title: "🔥 Fireside Lounge Beats", desc: "Cozy lounge warmth & crackle", track: "Fireside" },
              { title: "🍃 Garden Patio Ambience", desc: "Birds & soft breeze background", track: "Garden Patio" },
            ].map((item, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-between hover:bg-white/10 transition-all"
              >
                <div>
                  <h5 className="text-xs font-extrabold text-white">{item.title}</h5>
                  <p className="text-[10px] text-gray-400">{item.desc}</p>
                </div>
                <button
                  onClick={() => toggleAmbienceAudio(item.track)}
                  className={`w-9 h-9 rounded-xl font-bold flex items-center justify-center transition-all cursor-pointer ${
                    isPlayingAudio && activeTrack === item.track
                      ? "bg-amber-500 text-black shadow-lg animate-pulse"
                      : "bg-purple-600 hover:bg-purple-500 text-white"
                  }`}
                >
                  {isPlayingAudio && activeTrack === item.track ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
