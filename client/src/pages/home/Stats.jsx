import { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import Table from "../../components/Table";
import Badge from "../../components/Badge";
import styles from "./Pages.module.css";

function getJoinedDate(user) {
  const candidates = [user.createdAt, user.created_at, user.joinedAt, user.dateJoined, user.registeredAt, user.timestamp];
  for (const value of candidates) {
    let date = null;
    if (value?.toDate) date = value.toDate();
    else if (value instanceof Date) date = value;
    else if (typeof value === "number") date = new Date(value);
    else if (typeof value === "string" && value.trim()) date = new Date(value);
    if (date && !Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
  }
  return "—";
}

function formatDifficulty(value) {
  if (!value || typeof value !== "string") return "—";
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function getDifficultyWeight(value) {
  const d = (value || "").toLowerCase();
  if (d === "hard") return 3;
  if (d === "medium") return 2;
  if (d === "easy") return 1;
  return 0;
}

export default function Stats() {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [selectedPlayer, setSelectedPlayer] = useState(null);

  useEffect(() => {
    fetchLeaderboardStats();
  }, []);

  useEffect(() => {
    if (!selectedPlayer) return;
    function handleKeyDown(e) {
      if (e.key === "Escape") setSelectedPlayer(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPlayer]);

  async function fetchLeaderboardStats() {
    setLoading(true);
    try {
      const [usersSnap, usernamesSnap, leaderboardSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(collection(db, "usernames")),
        getDocs(collection(db, "leaderboard")),
      ]);

      const uidToUsername = {};
      usernamesSnap.docs.forEach(d => {
        const data = d.data();
        if (data.uid) uidToUsername[data.uid] = d.id;
      });

      const uidToStats = {};
      const usernameToStats = {};
      leaderboardSnap.docs.forEach(d => {
        const data = d.data();
        const statObj = {
          highestLevel: Number(data.HighestLevel ?? data.highestLevel ?? 0),
          coins: Number(data.Coins ?? data.coins ?? 0),
          highestDifficulty: data.HighestDifficulty ?? data.highestDifficulty ?? null,
          highestDifficultyRank: data.HighestDifficultyRank ?? data.highestDifficultyRank ?? null,
        };
        if (data.uid) uidToStats[data.uid] = statObj;
        uidToStats[d.id] = statObj;
        if (data.username) usernameToStats[data.username.toLowerCase()] = statObj;
      });

      const studentList = usersSnap.docs.map(d => {
        const userData = d.data();
        const username = uidToUsername[d.id] || uidToUsername[userData.uid] || userData.username || "—";
        const stats =
          uidToStats[d.id] ||
          uidToStats[userData.uid] ||
          usernameToStats[username.toLowerCase()] ||
          null;

        return {
          id: d.id,
          email: userData.email || "—",
          status: userData.status || "active",
          joined: getJoinedDate(userData),
          username,
          stats,
        };
      });

      // Match in-game Top Players ordering: Highest Level first, then Highest Difficulty (Hard > Medium > Easy)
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

        return a.username.localeCompare(b.username);
      });

      let currentRank = 0;
      const rankedList = studentList.map(player => {
        if (!player.stats) return { ...player, rank: null };
        currentRank += 1;
        return { ...player, rank: currentRank };
      });

      setPlayers(rankedList);
    } catch (err) {
      console.error("Failed to fetch leaderboard stats:", err);
    } finally {
      setLoading(false);
    }
  }

  const filtered = players.filter(p => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      p.username.toLowerCase().includes(query) ||
      p.email.toLowerCase().includes(query);

    const diff = (p.stats?.highestDifficulty || "").toLowerCase();
    const matchesDifficulty =
      difficultyFilter === "all" ||
      (difficultyFilter === "unranked" ? !p.stats : diff === difficultyFilter);

    return matchesSearch && matchesDifficulty;
  });

  const topPlayer = players.find(p => p.rank === 1 && p.username !== "—") || null;
  const highestLevelOverall = topPlayer?.stats?.highestLevel ?? 0;
  const totalCoinsOverall = players.reduce((sum, p) => sum + (p.stats?.coins ?? 0), 0);
  const rankedPlayersCount = players.filter(p => p.stats !== null).length;

  function difficultyBadgeColor(diff) {
    const d = (diff || "").toLowerCase();
    if (d === "hard") return "red";
    if (d === "medium") return "purple";
    return "yellow";
  }

  return (
    <div className={styles.page}>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>#1 Player</div>
          <div className={styles.statValue}>{topPlayer ? topPlayer.username : "—"}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Highest Level Achieved</div>
          <div className={styles.statValue}>{highestLevelOverall}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Ranked Players</div>
          <div className={styles.statValue}>{rankedPlayersCount}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>Total Coins Earned</div>
          <div className={styles.statValue}>{totalCoinsOverall.toLocaleString()}</div>
        </div>
      </div>

      <div className={`${styles.filterRow} ${styles.usersFilterRow}`}>
        <div className={styles.filterButtons}>
          {["all", "easy", "medium", "hard", "unranked"].map(f => (
            <button
              key={f}
              onClick={() => setDifficultyFilter(f)}
              className={`${styles.filterBtn} ${difficultyFilter === f ? styles.filterBtnActive : ""}`}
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
        empty={filtered.length === 0}
        emptyText="No player stats found."
      >
        {filtered.map(p => (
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
                  {p.stats.highestDifficultyRank != null ? ` (#${p.stats.highestDifficultyRank})` : ""}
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
        <div className={styles.modalBackdrop} onClick={() => setSelectedPlayer(null)}>
          <div
            className={styles.modalCard}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.modalTitle}>
                  {selectedPlayer.username !== "—" ? selectedPlayer.username : "Player Profile"}
                </h3>
                <p className={styles.modalSubtitle}>
                  {selectedPlayer.email} • Joined {selectedPlayer.joined}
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

            {selectedPlayer.stats ? (
              <div className={styles.playerStatsGrid}>
                <div className={styles.playerStatItem}>
                  <div className={styles.playerStatLabel}>Leaderboard Rank</div>
                  <div className={styles.playerStatValue}>#{selectedPlayer.rank}</div>
                </div>
                <div className={styles.playerStatItem}>
                  <div className={styles.playerStatLabel}>Highest Level</div>
                  <div className={styles.playerStatValue}>{selectedPlayer.stats.highestLevel}</div>
                </div>
                <div className={styles.playerStatItem}>
                  <div className={styles.playerStatLabel}>Coins</div>
                  <div className={styles.playerStatValue}>
                    {selectedPlayer.stats.coins.toLocaleString()}
                  </div>
                </div>
                <div className={styles.playerStatItem}>
                  <div className={styles.playerStatLabel}>Highest Difficulty</div>
                  <div className={styles.playerStatValue}>
                    {formatDifficulty(selectedPlayer.stats.highestDifficulty)}
                    {selectedPlayer.stats.highestDifficultyRank != null
                      ? ` (#${selectedPlayer.stats.highestDifficultyRank})`
                      : ""}
                  </div>
                </div>
              </div>
            ) : (
              <div className={styles.emptyStatsBox}>
                This student has an account (Joined {selectedPlayer.joined}) but hasn&apos;t recorded any leaderboard stats yet.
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