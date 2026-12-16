import { useState, useEffect, useMemo, useCallback } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import Table from "../../components/Table";
import Badge from "../../components/Badge";
import styles from "./Pages.module.css";

const DIFFICULTY_WEIGHT = {
  hard: 3,
  medium: 2,
  easy: 1,
};

const DIFFICULTY_FILTERS = ["all", "easy", "medium", "hard", "unranked"];

function getJoinedDate(user, fallbackDate) {
  const candidates = [
    user?.createdAt,
    user?.created_at,
    user?.joinedAt,
    user?.dateJoined,
    user?.registeredAt,
    user?.timestamp,
    fallbackDate,
  ];
  for (const value of candidates) {
    let date = null;
    if (value?.toDate) date = value.toDate();
    else if (value instanceof Date) date = value;
    else if (typeof value === "number") date = new Date(value);
    else if (typeof value === "string" && value.trim()) date = new Date(value);
    if (date && !Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
  }
  return "—";
}

function formatDifficulty(value) {
  if (!value || typeof value !== "string") return "—";
  const trimmed = value.trim();
  if (!trimmed) return "—";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

function getDifficultyWeight(value) {
  const key = String(value || "").trim().toLowerCase();
  return DIFFICULTY_WEIGHT[key] ?? 0;
}

function difficultyBadgeColor(diff) {
  const key = String(diff || "").trim().toLowerCase();
  if (key === "hard") return "red";
  if (key === "medium") return "purple";
  return "yellow";
}

function formatLabel(key) {
  if (!key) return "—";
  return String(key)
    .replace(/_/g, " ")
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (ch) => ch.toUpperCase())
    .trim();
}

function formatItemName(value) {
  if (!value) return "None";
  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function ChallengeSummary({ title, data, emptyLabel }) {
  return (
    <div className={styles.playerStatItem}>
      <div className={styles.playerStatLabel}>{title}</div>
      {data ? (
        <div className={styles.statsDetailText}>
          Period: {data.period || "—"}
          <br />
          Wins: {data.wins ?? 0} • Correct: {data.correct ?? 0}/{data.answers ?? 0} • Crits:{" "}
          {data.crits ?? 0} • DMG: {data.damage ?? 0} • Claimed:{" "}
          {Array.isArray(data.claimed) ? data.claimed.length : 0}
        </div>
      ) : (
        <div className={styles.statsDetailText}>{emptyLabel}</div>
      )}
    </div>
  );
}

export default function Stats() {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [selectedPlayer, setSelectedPlayer] = useState(null);

  const fetchLeaderboardStats = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [usersSnap, usernamesSnap, leaderboardSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(collection(db, "usernames")),
        getDocs(collection(db, "leaderboard")),
      ]);

      const uidToUsername = {};
      usernamesSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.uid) uidToUsername[data.uid] = d.id;
      });

      const uidToLeaderboard = {};
      const usernameToLeaderboard = {};

      leaderboardSnap.docs.forEach((d) => {
        const data = d.data();
        const entry = { ...data, docId: d.id };
        if (data.uid) uidToLeaderboard[data.uid] = entry;
        uidToLeaderboard[d.id] = entry;
        if (data.username) {
          usernameToLeaderboard[String(data.username).toLowerCase()] = entry;
        }
      });

      const studentList = usersSnap.docs.map((d) => {
        const userData = d.data();
        const username =
          uidToUsername[d.id] ||
          uidToUsername[userData.uid] ||
          userData.username ||
          uidToLeaderboard[d.id]?.username ||
          uidToLeaderboard[userData.uid]?.username ||
          "—";

        const lb =
          uidToLeaderboard[d.id] ||
          uidToLeaderboard[userData.uid] ||
          usernameToLeaderboard[String(username).toLowerCase()] ||
          null;

        const src = { ...(lb || {}), ...userData };
        const nestedStats = src.stats || src.playerStats || src.characterStats || {};
        const combat = src.combat || src.battleStats || {};
        const quiz = src.quiz || src.quizStats || {};

        const highestLevel = Number(
          src.HighestLevel ?? src.highestLevel ?? nestedStats.highestLevel ?? 0
        );
        const coins = Number(
          src.Coins ?? src.coins ?? nestedStats.coins ?? 0
        );
        const highestDifficulty =
          src.HighestDifficulty ??
          src.HighestDifficultyAchieved ??
          src.highestDifficulty ??
          null;
        const highestDifficultyRank =
          src.HighestDifficultyRank ?? src.highestDifficultyRank ?? null;

        const wins = Number(src.wins ?? src.totalWins ?? combat.wins ?? 0);
        const battlesLost = Number(
          src.battlesLost ?? src.losses ?? combat.battlesLost ?? combat.losses ?? 0
        );
        const correctAnswers = Number(
          src.correctAnswers ?? quiz.correctAnswers ?? quiz.correct ?? 0
        );
        const questionsAnswered = Number(
          src.questionsAnswered ??
            quiz.questionsAnswered ??
            quiz.totalQuestions ??
            quiz.answers ??
            0
        );
        const levelsCompleted = Number(
          src.levelsCompleted ?? nestedStats.levelsCompleted ?? 0
        );
        const statPoints = Number(src.statPoints ?? nestedStats.statPoints ?? 0);

        const hasAnyStats = Boolean(
          lb ||
            src.HighestLevel !== undefined ||
            src.highestLevel !== undefined ||
            src.Coins !== undefined ||
            src.coins !== undefined ||
            src.HighestDifficulty !== undefined ||
            src.highestDifficulty !== undefined ||
            src.wins !== undefined ||
            src.battlesLost !== undefined ||
            src.correctAnswers !== undefined ||
            src.questionsAnswered !== undefined ||
            src.levelsCompleted !== undefined ||
            src.dailyChallengeData ||
            src.weeklyChallengeData
        );

        const stats = hasAnyStats
          ? {
              docId: lb?.docId || d.id,
              uid: src.uid || d.id,
              username,
              email: userData.email || src.email || "—",
              createdAt: userData.createdAt || src.createdAt || null,
              highestLevel,
              coins,
              highestDifficulty,
              highestDifficultyRank,
              levelsCompleted,
              wins,
              battlesLost,
              correctAnswers,
              questionsAnswered,
              statPoints,
              playerStats: {
                damage: Number(nestedStats.damage ?? combat.damage ?? 0),
                defense: Number(nestedStats.defense ?? combat.defense ?? 0),
                hp: Number(nestedStats.hp ?? combat.hp ?? 0),
                time: Number(nestedStats.time ?? 0),
              },
              equippedSkin: src.equippedSkin ?? src.loadout?.equippedSkin ?? null,
              equippedAccessory:
                src.equippedAccessory ?? src.loadout?.equippedAccessory ?? null,
              ownedSkins: Array.isArray(src.ownedSkins) ? src.ownedSkins : [],
              ownedAccessories: Array.isArray(src.ownedAccessories)
                ? src.ownedAccessories
                : [],
              guideCompleted:
                src.guideCompleted && typeof src.guideCompleted === "object"
                  ? src.guideCompleted
                  : {},
              difficultyCompleted:
                src.difficultyCompleted && typeof src.difficultyCompleted === "object"
                  ? src.difficultyCompleted
                  : {},
              dailyChallengeData:
                src.dailyChallengeData && typeof src.dailyChallengeData === "object"
                  ? src.dailyChallengeData
                  : src.challenges?.daily || null,
              weeklyChallengeData:
                src.weeklyChallengeData && typeof src.weeklyChallengeData === "object"
                  ? src.weeklyChallengeData
                  : src.challenges?.weekly || null,
              tutorialSeen: Boolean(src.tutorialSeen),
              progressSchemaVersion: src.progressSchemaVersion ?? null,
            }
          : null;

        return {
          id: d.id,
          email: userData.email || src.email || "—",
          status: userData.status || "active",
          joined: getJoinedDate(userData, src.createdAt),
          username,
          stats,
        };
      });

      studentList.sort((a, b) => {
        if (a.stats && !b.stats) return -1;
        if (!a.stats && b.stats) return 1;
        if (!a.stats && !b.stats) return a.username.localeCompare(b.username);

        if (b.stats.highestLevel !== a.stats.highestLevel) {
          return b.stats.highestLevel - a.stats.highestLevel;
        }

        const diffB = getDifficultyWeight(b.stats.highestDifficulty);
        const diffA = getDifficultyWeight(a.stats.highestDifficulty);
        if (diffB !== diffA) {
          return diffB - diffA;
        }

        if (b.stats.coins !== a.stats.coins) {
          return b.stats.coins - a.stats.coins;
        }

        return a.username.localeCompare(b.username);
      });

      let currentRank = 0;
      const rankedList = studentList.map((player) => {
        if (!player.stats) return { ...player, rank: null };
        currentRank += 1;
        return { ...player, rank: currentRank };
      });

      setPlayers(rankedList);
    } catch (err) {
      console.error("Failed to fetch leaderboard stats:", err);
      setError("Unable to load player leaderboard stats right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboardStats();
  }, [fetchLeaderboardStats]);

  useEffect(() => {
    if (!selectedPlayer) return;
    function handleKeyDown(e) {
      if (e.key === "Escape") setSelectedPlayer(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPlayer]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return players.filter((p) => {
      const matchesSearch =
        !query ||
        p.username.toLowerCase().includes(query) ||
        p.email.toLowerCase().includes(query);

      const diff = (p.stats?.highestDifficulty || "").toLowerCase();
      const matchesDifficulty =
        difficultyFilter === "all" ||
        (difficultyFilter === "unranked" ? !p.stats : diff === difficultyFilter);

      return matchesSearch && matchesDifficulty;
    });
  }, [players, searchQuery, difficultyFilter]);

  const summary = useMemo(() => {
    const topPlayer = players.find((p) => p.rank === 1 && p.username !== "—") || null;
    const highestLevelOverall = topPlayer?.stats?.highestLevel ?? 0;
    const totalCoinsOverall = players.reduce((sum, p) => sum + (p.stats?.coins ?? 0), 0);
    const rankedPlayersCount = players.filter((p) => p.stats !== null).length;
    return {
      topPlayer,
      highestLevelOverall,
      totalCoinsOverall,
      rankedPlayersCount,
    };
  }, [players]);

  const selectedStats = selectedPlayer?.stats || null;

  const modalDetails = useMemo(() => {
    if (!selectedStats) {
      return {
        accuracyRate: "—",
        completedGuides: [],
        completedLevels: [],
      };
    }

    const accuracyRate =
      selectedStats.questionsAnswered > 0
        ? `${Math.round(
            (selectedStats.correctAnswers / selectedStats.questionsAnswered) * 100
          )}%`
        : "—";

    const completedGuides = Object.entries(selectedStats.guideCompleted)
      .filter(([, done]) => Boolean(done))
      .map(([key]) => formatLabel(key));

    const completedLevels = Object.entries(selectedStats.difficultyCompleted).map(
      ([levelKey, modes]) => {
        const activeModes =
          modes && typeof modes === "object"
            ? Object.entries(modes)
                .filter(([, done]) => Boolean(done))
                .map(([modeKey]) => formatDifficulty(modeKey))
            : [];
        return {
          level: formatLabel(levelKey),
          modes: activeModes,
        };
      }
    );

    return { accuracyRate, completedGuides, completedLevels };
  }, [selectedStats]);

  return (
    <div className={styles.page}>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>#1 Player</div>
          <div className={styles.statValue}>
            {summary.topPlayer ? summary.topPlayer.username : "—"}
          </div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Highest Level Achieved</div>
          <div className={styles.statValue}>{summary.highestLevelOverall}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Ranked Players</div>
          <div className={styles.statValue}>{summary.rankedPlayersCount}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Total Coins Earned</div>
          <div className={styles.statValue}>
            {summary.totalCoinsOverall.toLocaleString()}
          </div>
        </div>
      </div>

      {error && (
        <div className={styles.emptyStatsBox}>
          <div>{error}</div>
          <button
            type="button"
            className={styles.rowBtn}
            onClick={fetchLeaderboardStats}
          >
            Retry
          </button>
        </div>
      )}

      <div className={`${styles.filterRow} ${styles.usersFilterRow}`}>
        <div className={styles.filterButtons}>
          {DIFFICULTY_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setDifficultyFilter(f)}
              className={`${styles.filterBtn} ${
                difficultyFilter === f ? styles.filterBtnActive : ""
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
        <div className={`${styles.searchRow} ${styles.usersSearchRow}`}>
          <input
            type="text"
            className={styles.searchBox}
            placeholder="Search player or email"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <Table
        columns={[
          "Rank",
          "Player",
          "Highest Level",
          "Coins",
          "Highest Difficulty Achieved",
          "Actions",
        ]}
        loading={loading}
        empty={!loading && filtered.length === 0}
        emptyText="No player stats found."
      >
        {filtered.map((p) => (
          <tr key={p.id}>
            <td>{p.rank != null ? `#${p.rank}` : "—"}</td>
            <td>
              <div>{p.username}</div>
              <div className={styles.muted}>{p.email}</div>
            </td>
            <td>{p.stats ? p.stats.highestLevel : "—"}</td>
            <td>{p.stats ? p.stats.coins.toLocaleString() : "—"}</td>
            <td>
              {p.stats?.highestDifficulty ? (
                <Badge color={difficultyBadgeColor(p.stats.highestDifficulty)}>
                  {formatDifficulty(p.stats.highestDifficulty)}
                  {p.stats.highestDifficultyRank != null
                    ? ` (#${p.stats.highestDifficultyRank})`
                    : ""}
                </Badge>
              ) : (
                "—"
              )}
            </td>
            <td className={styles.actionsCell}>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={`${styles.rowBtn} ${styles.rowBtnStats}`}
                  onClick={() => setSelectedPlayer(p)}
                >
                  Details
                </button>
              </div>
            </td>
          </tr>
        ))}
      </Table>

      {selectedPlayer && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setSelectedPlayer(null)}
        >
          <div
            className={`${styles.modalCard} ${styles.statsDetailModalCard}`}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.modalTitle}>
                  {selectedPlayer.username !== "—"
                    ? selectedPlayer.username
                    : "Player Profile"}
                </h3>
                <p className={styles.modalSubtitle}>
                  {selectedPlayer.email} • Joined {selectedPlayer.joined} • Status:{" "}
                  {selectedPlayer.status.charAt(0).toUpperCase() +
                    selectedPlayer.status.slice(1)}
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setSelectedPlayer(null)}
                aria-label="Close player details"
              >
                ×
              </button>
            </div>

            {selectedStats ? (
              <div className={styles.statsDetailBody}>
                <div className={styles.statsDetailGroupTitle}>
                  Progression &amp; Leaderboard
                </div>
                <div className={styles.playerStatsGrid}>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Leaderboard Rank</div>
                    <div className={styles.playerStatValue}>#{selectedPlayer.rank}</div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Highest Level</div>
                    <div className={styles.playerStatValue}>
                      {selectedStats.highestLevel}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Levels Completed</div>
                    <div className={styles.playerStatValue}>
                      {selectedStats.levelsCompleted}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Coins</div>
                    <div className={styles.playerStatValue}>
                      {selectedStats.coins.toLocaleString()}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Highest Difficulty</div>
                    <div className={styles.playerStatValue}>
                      {formatDifficulty(selectedStats.highestDifficulty)}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Difficulty Rank</div>
                    <div className={styles.playerStatValue}>
                      {selectedStats.highestDifficultyRank != null
                        ? `#${selectedStats.highestDifficultyRank}`
                        : "—"}
                    </div>
                  </div>
                </div>

                <div className={styles.statsDetailGroupTitle}>
                  Battles &amp; Quiz Performance
                </div>
                <div className={styles.playerStatsGrid}>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Wins / Battles Lost</div>
                    <div className={styles.playerStatValue}>
                      {selectedStats.wins}W / {selectedStats.battlesLost}L
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Quiz Accuracy</div>
                    <div className={styles.playerStatValue}>
                      {selectedStats.correctAnswers} / {selectedStats.questionsAnswered} (
                      {modalDetails.accuracyRate})
                    </div>
                  </div>
                </div>

                <div className={styles.statsDetailGroupTitle}>
                  Character Stats &amp; Loadout
                </div>
                <div className={styles.playerStatsGrid}>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>
                      Attribute Points &amp; Stats
                    </div>
                    <div className={styles.playerStatValue}>
                      {selectedStats.statPoints} pts • DMG{" "}
                      {selectedStats.playerStats.damage} / DEF{" "}
                      {selectedStats.playerStats.defense} / HP{" "}
                      {selectedStats.playerStats.hp} / TIME{" "}
                      {selectedStats.playerStats.time}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Equipped Gear</div>
                    <div className={styles.playerStatValue}>
                      Skin: {formatItemName(selectedStats.equippedSkin)} • Acc:{" "}
                      {formatItemName(selectedStats.equippedAccessory)}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>
                      Owned Skins ({selectedStats.ownedSkins.length})
                    </div>
                    <div className={styles.statsDetailText}>
                      {selectedStats.ownedSkins.length > 0
                        ? selectedStats.ownedSkins.map(formatItemName).join(", ")
                        : "None"}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>
                      Owned Accessories ({selectedStats.ownedAccessories.length})
                    </div>
                    <div className={styles.statsDetailText}>
                      {selectedStats.ownedAccessories.length > 0
                        ? selectedStats.ownedAccessories.map(formatItemName).join(", ")
                        : "None"}
                    </div>
                  </div>
                </div>

                <div className={styles.statsDetailGroupTitle}>
                  Guides &amp; Completed Difficulties
                </div>
                <div className={styles.playerStatsGrid}>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>Guides Completed</div>
                    <div className={styles.statsDetailText}>
                      {modalDetails.completedGuides.length > 0
                        ? modalDetails.completedGuides.join(", ")
                        : "None yet"}
                    </div>
                  </div>
                  <div className={styles.playerStatItem}>
                    <div className={styles.playerStatLabel}>
                      Difficulty Cleared per Level
                    </div>
                    <div className={styles.statsDetailText}>
                      {modalDetails.completedLevels.length > 0
                        ? modalDetails.completedLevels
                            .map(
                              (item) =>
                                `${item.level}: ${
                                  item.modes.length > 0
                                    ? item.modes.join(", ")
                                    : "None"
                                }`
                            )
                            .join(" | ")
                        : "None yet"}
                    </div>
                  </div>
                </div>

                <div className={styles.statsDetailGroupTitle}>Challenges</div>
                <div className={styles.playerStatsGrid}>
                  <ChallengeSummary
                    title="Daily Challenge"
                    data={selectedStats.dailyChallengeData}
                    emptyLabel="No daily challenge data"
                  />
                  <ChallengeSummary
                    title="Weekly Challenge"
                    data={selectedStats.weeklyChallengeData}
                    emptyLabel="No weekly challenge data"
                  />
                </div>
              </div>
            ) : (
              <div className={styles.emptyStatsBox}>
                This student has an account (Joined {selectedPlayer.joined}) but
                hasn&apos;t recorded any leaderboard stats yet.
              </div>
            )}

            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.rowBtn}
                onClick={() => setSelectedPlayer(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}