import { useState, useEffect, useCallback } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import Table from "../../components/Table";
import Badge from "../../components/Badge";
import styles from "./Pages.module.css";

function getJoinedDate(user) {
  const candidates = [
    user.createdAt,
    user.created_at,
    user.joinedAt,
    user.dateJoined,
    user.registeredAt,
    user.timestamp,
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

export default function Users() {
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [filter, setFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchAllUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [usersSnap, teachersSnap, adminsSnap, usernamesSnap, leaderboardSnap] =
        await Promise.all([
          getDocs(collection(db, "users")),
          getDocs(collection(db, "teacheraccounts")),
          getDocs(collection(db, "adminaccounts")),
          getDocs(collection(db, "usernames")),
          getDocs(collection(db, "leaderboard")),
        ]);

      const uidToUsername = {};
      usernamesSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.uid) uidToUsername[data.uid] = d.id;
      });

      const uidToStats = {};
      leaderboardSnap.docs.forEach((d) => {
        const data = d.data();
        const targetUid = data.uid || d.id;
        if (targetUid) {
          uidToStats[targetUid] = {
            highestLevel: data.HighestLevel ?? data.highestLevel ?? 0,
          };
        }
      });

      const combinedUsers = [
        ...usersSnap.docs.map((d) => {
          const data = d.data();
          const uid = data.uid || d.id;
          const stats = uidToStats[uid] || uidToStats[d.id] || null;
          const username =
            uidToUsername[uid] || uidToUsername[d.id] || data.username || "—";
          return {
            id: d.id,
            uid,
            col: "users",
            role: "Student",
            ...data,
            username,
            highestLevel: stats?.highestLevel ?? 0,
          };
        }),
        ...teachersSnap.docs.map((d) => ({
          id: d.id,
          uid: d.data().uid || d.id,
          col: "teacheraccounts",
          role: "Teacher",
          ...d.data(),
        })),
        ...adminsSnap.docs.map((d) => ({
          id: d.id,
          uid: d.data().uid || d.id,
          col: "adminaccounts",
          role: "Admin",
          ...d.data(),
        })),
      ];

      const uniqueUsers = Array.from(
        new Map(
          combinedUsers
            .filter((u) => u.email || u.admin_email)
            .map((item) => [
              (item.email || item.admin_email).trim().toLowerCase(),
              item,
            ])
        ).values()
      );

      setAllUsers(uniqueUsers);
    } catch (err) {
      console.error("Failed to fetch users:", err);
      setErrorMsg("Failed to load users from Firestore.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllUsers();
  }, [fetchAllUsers]);

  const filtered = allUsers.filter((u) => {
    const matchesFilter = filter === "all" || u.role.toLowerCase() === filter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (u.username || "").toLowerCase().includes(q) ||
      (u.email || u.admin_email || "").toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  function roleBadgeColor(role) {
    if (role === "Teacher") return "purple";
    if (role === "Admin") return "blue";
    return "yellow";
  }

  return (
    <div className={styles.page}>
      {errorMsg && <div className={styles.modalError}>{errorMsg}</div>}

      <div className={`${styles.filterRow} ${styles.usersFilterRow}`}>
        <div className={styles.filterButtons}>
          {["all", "student", "teacher", "admin"].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`${styles.filterBtn} ${
                filter === f ? styles.filterBtnActive : ""
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
              <span className={styles.filterCount}>
                {f === "all"
                  ? allUsers.length
                  : allUsers.filter((u) => u.role.toLowerCase() === f).length}
              </span>
            </button>
          ))}
        </div>
        <div className={`${styles.searchRow} ${styles.usersSearchRow}`}>
          <input
            type="text"
            className={styles.searchBox}
            placeholder="Search Users"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <Table
        columns={[
          "Username",
          "Email",
          "Role",
          "Highest Level",
          "Status",
          "Joined",
        ]}
        loading={loading}
        empty={!loading && filtered.length === 0}
        emptyText="No users found."
      >
        {filtered.map((u) => {
          const rowKey = `${u.col}/${u.id}`;
          const isInactive = (u.status || "active").toLowerCase() === "inactive";

          return (
            <tr key={rowKey}>
              <td>{u.username || "—"}</td>
              <td className={styles.muted}>
                {u.email || u.admin_email || "—"}
              </td>
              <td>
                <Badge color={roleBadgeColor(u.role)}>
                  {u.role.charAt(0).toUpperCase() + u.role.slice(1)}
                </Badge>
              </td>
              <td>{u.highestLevel || "—"}</td>
              <td>
                <Badge color={isInactive ? "red" : "green"}>
                  {u.status
                    ? u.status.charAt(0).toUpperCase() + u.status.slice(1)
                    : "Active"}
                </Badge>
              </td>
              <td className={`${styles.muted} ${styles.joinedCell}`}>
                {getJoinedDate(u)}
              </td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}