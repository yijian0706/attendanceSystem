"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import styles from "./home.module.css"; 

const Map = dynamic(() => import("./components/Map"), {
  ssr: false,
  loading: () => (
    <div className={styles.mapSkeleton}>
      <div className={styles.mapSkeletonInner}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
          <circle cx="12" cy="9" r="2.5"/>
        </svg>
        <span>定位中…</span>
      </div>
    </div>
  ),
});

const OFFICE_LOCATION = { latitude: 1.4854, longitude: 103.7618 };

interface Log {
  type: "IN" | "OUT";
  status: string;
  punch_time: string;
  distance_from_office?: number;
  distance?: number;
  is_suspicious?: number;
}

interface Stats {
  total_days: number;
  onsite_count: number;
}

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [showToast, setShowToast] = useState(false);
  const [username, setUsername] = useState("");
  const [userRole, setUserRole] = useState(""); // 新增：存储角色
  const [userLoc, setUserLoc] = useState({ lat: 0, lng: 0 });
  const [remark, setRemark] = useState("");
  const [history, setHistory] = useState<Log[]>([]);
  const [stats, setStats] = useState<Stats>({ total_days: 0, onsite_count: 0 });
  const [punchType, setPunchType] = useState<"IN" | "OUT">("IN");
  const [workHours, setWorkHours] = useState("0.00");
  const [currentTime, setCurrentTime] = useState(new Date());

  const router = useRouter();

  const authenticatedFetch = useCallback(async (url: string, options: any = {}) => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return null;
    }

    const headers = {
      ...options.headers,
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
    };

    try {
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401 || res.status === 403) {
        localStorage.clear();
        router.push("/login");
        return null;
      }
      return res.json();
    } catch (err) {
      console.error("Fetch Error:", err);
      return null;
    }
  }, [router]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const showToastMessage = (msg: string, type: "success" | "error" = "success") => {
    setToastMsg(msg);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const calculateDailyWork = useCallback((logs: Log[]) => {
    const todayStr = new Date().toDateString();
    const todayLogs = logs
      .filter((l) => new Date(l.punch_time).toDateString() === todayStr)
      .sort((a, b) => new Date(b.punch_time).getTime() - new Date(a.punch_time).getTime());

    if (todayLogs.length === 0) {
      setPunchType("IN");
      setWorkHours("0.00");
      return;
    }

    const lastLog = todayLogs[0];
    if (lastLog.type === "IN") {
      setPunchType("OUT");
      setWorkHours("0.00");
    } else {
      setPunchType("IN");
      const firstIn = [...todayLogs].reverse().find((l) => l.type === "IN");
      const lastOut = todayLogs.find((l) => l.type === "OUT");
      if (firstIn && lastOut) {
        const diff = new Date(lastOut.punch_time).getTime() - new Date(firstIn.punch_time).getTime();
        setWorkHours((diff / (1000 * 60 * 60)).toFixed(2));
      }
    }
  }, []);

  const fetchStats = useCallback(async (userId: string) => {
    const data = await authenticatedFetch(`http://localhost:5001/api/stats/${userId}`);
    if (data && data.success) setStats(data.stats);
  }, [authenticatedFetch]);

  const fetchHistory = useCallback(async (userId: string) => {
    const data = await authenticatedFetch(`http://localhost:5001/api/history/${userId}`);
    if (data && data.success) {
      setHistory(data.logs);
      calculateDailyWork(data.logs);
    }
  }, [authenticatedFetch, calculateDailyWork]);

  useEffect(() => {
    const savedUser = localStorage.getItem("username");
    const userId = localStorage.getItem("user_id");
    const token = localStorage.getItem("token");
    const role = localStorage.getItem("role"); // 读取角色

    if (!savedUser || !userId || !token) {
      router.push("/login");
      return;
    }

    setUsername(savedUser);
    setUserRole(role || "employee"); // 设置角色状态
    fetchHistory(userId);
    fetchStats(userId);
    
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) =>
        setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      );
    }
  }, [router, fetchHistory, fetchStats]);

  const handlePunch = () => {
    setLoading(true);
    const userId = localStorage.getItem("user_id");
    navigator.geolocation.getCurrentPosition(async (position) => {
      const { latitude, longitude } = position.coords;
      setUserLoc({ lat: latitude, lng: longitude });
      try {
        const data = await authenticatedFetch("http://localhost:5001/api/punch-in", {
          method: "POST",
          body: JSON.stringify({ lat: latitude, lng: longitude, remark }),
        });
        if (data && data.success) {
          const typeText = data.type === "IN" ? "上班" : "下班";
          showToastMessage(`${typeText}成功 ${data.is_suspicious ? '(疑似代打卡)' : ''}`);
          setRemark("");
          if (userId) { fetchHistory(userId); fetchStats(userId); }
        } else if (data) {
          showToastMessage(data.message || "打卡失败", "error");
        }
      } catch (e) {
        showToastMessage("服务器连接失败", "error");
      }
      setLoading(false);
    });
  };

  const formatDateLabel = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return "今天";
    if (date.toDateString() === yesterday.toDateString()) return "昨天";
    return date.toLocaleDateString("zh-CN", { month: "long", day: "numeric" });
  };

  const isOnDuty = punchType === "OUT";
  const attendanceRate = stats.total_days > 0 ? Math.round((stats.onsite_count / stats.total_days) * 100) : 0;

  return (
    <div className={styles.root}>
      <div className={`${styles.toast} ${toastType === 'error' ? styles.error : ''} ${showToast ? styles.show : ""}`}>
        <span className={styles.toastDot} />
        {toastMsg}
      </div>

      <div className={styles.shell}>
        <div className={styles.headerCard}>
          <div className={styles.headerTop}>
            <span className={styles.brand}>WorkTrack PRO</span>
            <div style={{ display: 'flex', gap: '10px' }}>
              {/* 如果是管理员，显示设置图标进入后台 */}
              {userRole === 'admin' && (
                <button className={styles.logoutBtn} onClick={() => router.push("/admin")}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                  </svg>
                </button>
              )}
              <button className={styles.logoutBtn} onClick={() => { localStorage.clear(); router.push("/login"); }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
              </button>
            </div>
          </div>
          <div className={styles.greetingText}>欢迎回来,</div>
          <div className={styles.usernameText}>{username || "—"} {userRole === 'admin' && <span style={{fontSize: '12px', opacity: 0.6}}>(Admin)</span>}</div>
          <div className={styles.clockDisplay}>
            {currentTime.toLocaleDateString("zh-CN", { weekday: "long", month: "short", day: "numeric" })}
            &nbsp;&nbsp;
            {currentTime.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
          </div>
          <div className={styles.statusRow}>
            <div>
              <div className={styles.workLabel}>今日累计</div>
              <div className={styles.workValue}>{workHours}<span className={styles.workUnit}>hrs</span></div>
            </div>
            <div className={`${styles.dutyPill} ${isOnDuty ? styles.on : styles.off}`}>
              <span className={`${styles.dutyDot} ${isOnDuty ? styles.on : ""}`} />
              {isOnDuty ? "在岗工作中" : "非办公状态"}
            </div>
          </div>
        </div>

        <div className={styles.navBar}>
          <button className={styles.navBtn} onClick={() => router.push("/leave")}>
            <span className={styles.navIcon}>🚑</span>
            申请 MC / 请假
          </button>
          
          {/* 这里也可以作为管理员的另一个醒目入口 */}
          {userRole === 'admin' ? (
            <button className={styles.navBtn} onClick={() => router.push("/admin")}>
              <span className={styles.navIcon}>🛡️</span>
              管理面板
            </button>
          ) : (
            <button className={styles.navBtn} style={{ opacity: 0.5, cursor: 'not-allowed' }}>
              <span className={styles.navIcon}>📊</span>
              更多功能
            </button>
          )}
        </div>

        {/* Stats Section */}
        <div className={styles.statsStrip}>
          <div className={styles.statTile}>
            <div className={styles.statTileLabel}>出勤天数</div>
            <div className={`${styles.statTileValue} ${styles.blue}`}>{stats.total_days}</div>
          </div>
          <div className={styles.statTile}>
            <div className={styles.statTileLabel}>现场天数</div>
            <div className={`${styles.statTileValue} ${styles.green}`}>{stats.onsite_count}</div>
          </div>
          <div className={styles.statTile}>
            <div className={styles.statTileLabel}>出勤率</div>
            <div className={styles.statTileValue}>{attendanceRate}%</div>
          </div>
        </div>

        {/* Map View */}
        <div className={styles.mapCard}>
          <Map userLoc={userLoc} officeLoc={[OFFICE_LOCATION.latitude, OFFICE_LOCATION.longitude]} />
        </div>

        {/* Action Panel */}
        <div className={styles.actionCard}>
          <input 
            className={styles.remarkField} 
            type="text" 
            value={remark} 
            onChange={(e) => setRemark(e.target.value)} 
            placeholder="填写备注 (如: Outstation/Training...)" 
          />
          <button 
            className={`${styles.punchBtn} ${punchType === "IN" ? styles.in : styles.out}`} 
            onClick={handlePunch} 
            disabled={loading}
          >
            {loading ? <span className={`${styles.spinner} ${punchType === 'OUT' ? styles.dark : ''}`} /> : (punchType === "IN" ? "CLOCK IN" : "CLOCK OUT")}
          </button>
        </div>

        {/* Log List */}
        <div className={styles.logsCard}>
          <div className={styles.logsHeader}>
            <span className={styles.logsTitle}>历史记录</span>
            <span className={styles.logsCount}>{history.length}</span>
          </div>
          {(() => {
            const groups: Record<string, Log[]> = {};
            history.forEach((log) => {
              const label = formatDateLabel(log.punch_time);
              if (!groups[label]) groups[label] = [];
              groups[label].push(log);
            });
            return Object.entries(groups).map(([label, logs]) => (
              <div className={styles.dateGroup} key={label}>
                <div className={styles.dateLabelRow}>
                  <span className={styles.dateLabel}>{label}</span>
                  <div className={styles.dateLine} />
                </div>
                {logs.map((log, i) => (
                  <div className={`${styles.logItem} ${log.is_suspicious ? styles.suspicious : ''}`} key={i}>
                    <span className={`${styles.logTypeBadge} ${log.type === "IN" ? styles.in : styles.out}`}>{log.type}</span>
                    <div style={{ flex: 1 }}>
                      <div className={styles.logStatusText}>
                        {log.status} 
                        {log.is_suspicious ? <span className={styles.warningTag}>IP 异常</span> : ""}
                      </div>
                      <div className={styles.logTimeText}>{new Date(log.punch_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                    </div>
                    <div className={styles.logDist}>{(log.distance_from_office ?? log.distance)}m</div>
                  </div>
                ))}
              </div>
            ));
          })()}
        </div>
      </div>
    </div>
  );
}