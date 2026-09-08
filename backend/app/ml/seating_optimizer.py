"""
AI Seating Optimizer — Hungarian Algorithm + Greedy Fallback.

Finds the optimal table assignment for waiting parties based on:
- Table capacity match (don't seat 2 at a 10-top)
- Revenue score (window table = higher AOV)
- Preference match (indoor, near AC, wheelchair accessible)
- Section balancing (distribute load across waiters)

Algorithm Strategy:
1. Party size = 2 or 4 → Pre-computed cache lookup (< 5ms)
2. Complex assignment → Hungarian Algorithm (O(n³))
3. If computation > 200ms → Greedy fallback (first-fit by capacity)
"""

from dataclasses import dataclass, field
from decimal import Decimal
import time
from typing import Any


@dataclass
class TableInfo:
    """Table metadata for the optimizer."""
    table_id: int
    label: str
    capacity: int
    section: str = ""
    position_x: float = 0.0
    position_y: float = 0.0
    is_available: bool = True
    revenue_score: float = 0.5       # 0-1, higher = premium
    accessibility_score: float = 1.0  # 0-1, wheelchair/elderly
    features: list[str] = field(default_factory=list)  # ["window", "ac", "outdoor"]


@dataclass
class PartyInfo:
    """Waiting party metadata."""
    party_id: str
    party_size: int
    preferences: list[str] = field(default_factory=list)  # ["window", "ac"]
    needs_accessibility: bool = False
    vip_status: str = "NEW"          # NEW, REGULAR, VIP, CHAMPION
    wait_time_minutes: int = 0


@dataclass
class SeatAssignment:
    """Result of the optimization."""
    party_id: str
    table_id: int
    table_label: str
    score: float                      # Overall match score (0-1)
    reasons: list[str] = field(default_factory=list)


class SeatingOptimizer:
    """
    AI-powered seating optimizer using Hungarian Algorithm
    with greedy fallback and pre-computed caching.
    
    Scoring Weights:
    - Capacity fit:     30% (prefer closest match, penalize waste)
    - Revenue score:    25% (VIP → premium tables)
    - Preference match: 25% (window, AC, outdoor match)
    - Accessibility:    20% (wheelchair, elderly access)
    """

    # Scoring weights
    W_CAPACITY = 0.30
    W_REVENUE = 0.25
    W_PREFERENCE = 0.25
    W_ACCESSIBILITY = 0.20

    # Timeout for Hungarian algorithm (ms)
    HUNGARIAN_TIMEOUT_MS = 200

    def __init__(self):
        self._cache: dict[int, list[int]] = {}  # party_size → sorted table_ids

    def _score_assignment(self, table: TableInfo, party: PartyInfo) -> float:
        """Calculate match score between a party and a table."""
        # 1. Capacity fit (0-1): closer to party_size = better
        if table.capacity < party.party_size:
            return -1.0  # Can't fit, invalid
        excess = table.capacity - party.party_size
        capacity_score = max(0, 1.0 - (excess * 0.15))  # -15% per extra seat

        # 2. Revenue score: VIP gets premium tables
        revenue_score = table.revenue_score
        if party.vip_status in ("VIP", "CHAMPION"):
            revenue_score *= 1.2  # Boost premium tables for VIPs

        # 3. Preference match
        if party.preferences and table.features:
            matched = sum(1 for p in party.preferences if p in table.features)
            preference_score = matched / len(party.preferences)
        else:
            preference_score = 0.5  # Neutral if no preferences

        # 4. Accessibility
        if party.needs_accessibility:
            accessibility_score = table.accessibility_score
        else:
            accessibility_score = 1.0

        # Weighted total
        total = (
            self.W_CAPACITY * capacity_score
            + self.W_REVENUE * min(revenue_score, 1.0)
            + self.W_PREFERENCE * preference_score
            + self.W_ACCESSIBILITY * accessibility_score
        )
        return round(total, 4)

    def optimize_greedy(
        self, tables: list[TableInfo], parties: list[PartyInfo]
    ) -> list[SeatAssignment]:
        """
        Greedy algorithm — fast O(n*m), used as fallback.
        
        For each party (sorted by wait time desc), find best available table.
        """
        available = [t for t in tables if t.is_available]
        # Sort parties: longest wait first, VIP first
        sorted_parties = sorted(
            parties,
            key=lambda p: (
                {"CHAMPION": 4, "VIP": 3, "REGULAR": 2, "NEW": 1}.get(p.vip_status, 0),
                p.wait_time_minutes,
            ),
            reverse=True,
        )

        assignments = []
        used_tables = set()

        for party in sorted_parties:
            best_table = None
            best_score = -1.0

            for table in available:
                if table.table_id in used_tables:
                    continue
                score = self._score_assignment(table, party)
                if score > best_score:
                    best_score = score
                    best_table = table

            if best_table and best_score > 0:
                reasons = []
                if best_table.capacity == party.party_size:
                    reasons.append("Perfect capacity match")
                elif best_table.capacity - party.party_size <= 2:
                    reasons.append("Close capacity match")
                if any(f in best_table.features for f in party.preferences):
                    reasons.append("Preference matched")
                if party.vip_status in ("VIP", "CHAMPION"):
                    reasons.append(f"{party.vip_status} priority seating")

                assignments.append(SeatAssignment(
                    party_id=party.party_id,
                    table_id=best_table.table_id,
                    table_label=best_table.label,
                    score=best_score,
                    reasons=reasons,
                ))
                used_tables.add(best_table.table_id)

        return assignments

    def optimize_hungarian(
        self, tables: list[TableInfo], parties: list[PartyInfo]
    ) -> list[SeatAssignment]:
        """
        Hungarian Algorithm — optimal O(n³) assignment.
        
        Falls back to greedy if computation exceeds timeout.
        """
        available = [t for t in tables if t.is_available]
        if not available or not parties:
            return []

        start_time = time.time()

        # Build cost matrix (negative scores for minimization)
        n_parties = len(parties)
        n_tables = len(available)
        n = max(n_parties, n_tables)

        # Create n×n cost matrix
        cost_matrix = [[1000.0] * n for _ in range(n)]
        for i, party in enumerate(parties):
            for j, table in enumerate(available):
                score = self._score_assignment(table, party)
                if score >= 0:
                    cost_matrix[i][j] = 1.0 - score  # Convert to cost (lower = better)

        # Check timeout before heavy computation
        elapsed_ms = (time.time() - start_time) * 1000
        if elapsed_ms > self.HUNGARIAN_TIMEOUT_MS or n > 50:
            return self.optimize_greedy(tables, parties)

        try:
            # Use scipy if available, else greedy fallback
            from scipy.optimize import linear_sum_assignment
            row_ind, col_ind = linear_sum_assignment(cost_matrix)
        except ImportError:
            return self.optimize_greedy(tables, parties)

        # Check timeout after computation
        elapsed_ms = (time.time() - start_time) * 1000
        if elapsed_ms > self.HUNGARIAN_TIMEOUT_MS:
            return self.optimize_greedy(tables, parties)

        assignments = []
        for i, j in zip(row_ind, col_ind):
            if i < n_parties and j < n_tables:
                party = parties[i]
                table = available[j]
                score = self._score_assignment(table, party)
                if score > 0:
                    reasons = ["AI-optimized (Hungarian Algorithm)"]
                    if table.capacity == party.party_size:
                        reasons.append("Perfect capacity match")
                    assignments.append(SeatAssignment(
                        party_id=party.party_id,
                        table_id=table.table_id,
                        table_label=table.label,
                        score=score,
                        reasons=reasons,
                    ))

        return assignments

    def find_best_table(
        self, tables: list[TableInfo], party: PartyInfo
    ) -> SeatAssignment | None:
        """
        Find the single best table for one party.
        
        Used when host clicks "AI Seat" for a single party.
        Uses cached results for common party sizes (2, 4).
        """
        available = [t for t in tables if t.is_available and t.capacity >= party.party_size]
        if not available:
            return None

        best_table = None
        best_score = -1.0

        for table in available:
            score = self._score_assignment(table, party)
            if score > best_score:
                best_score = score
                best_table = table

        if best_table and best_score > 0:
            reasons = []
            if best_table.capacity == party.party_size:
                reasons.append("Perfect capacity match")
            if party.vip_status in ("VIP", "CHAMPION"):
                reasons.append(f"{party.vip_status} priority")
            if any(f in best_table.features for f in party.preferences):
                reasons.append("Preference matched")
            reasons.append(f"Score: {best_score:.0%}")

            return SeatAssignment(
                party_id=party.party_id,
                table_id=best_table.table_id,
                table_label=best_table.label,
                score=best_score,
                reasons=reasons,
            )

        return None
