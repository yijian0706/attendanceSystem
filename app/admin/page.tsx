"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import styles from "./admin.module.css";

interface AttendanceSummary {
  username: string;
  staff_id: string;
  type: "IN" | "OUT" | null;
  status: string | null;
  punch_time: string | null;
  is_suspicious: number;
  is_late: number;
}

interface LeaveRequest {
  id: number;
  user_id: number;
  username: string;
  staff_id: string;
  type: string;
  reason: string;
  start_date: string;
  end_date: string;
  status: string;
}

function getInitials(name: string) {
  return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
}

export default function AdminDashboard() {
  const router = useRouter();
  const [attendance, setAttendance] = useState<AttendanceSummary[]>([]);
  const [pendingLeaves, setPendingLeaves] = useState<LeaveRequest[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const authFetch = useCallback(async (url: string, options: RequestInit = {}) => {
    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return null; }
    const res = await fetch(url, {
      ...options,
      headers: { ...options.headers, "Authorization": `Bearer ${token}`, "Content-Type": "application/json" }
    });
    if (res.status === 401 || res.status === 403) { router.push("/login"); return null; }
    return res.json();
  }, [router]);

  const refreshData = useCallback(async () => {
    const [attData, leaveData] = await Promise.all([
      authFetch("http://localhost:5001/api/admin/attendance-summary"),
      authFetch("http://localhost:5001/api/admin/pending-leaves"),
    ]);
    if (attData?.success) setAttendance(attData.summary);
    if (leaveData?.success) setPendingLeaves(leaveData.requests);
    setLastUpdated(new Date());
  }, [authFetch]);

  useEffect(() => { refreshData(); }, [refreshData]);

  const handleAction = async (requestId: number, status: "Approved" | "Rejected") => {
    const remark = prompt(`请输入${status === "Approved" ? "批准" : "拒绝"}备注:`);
    if (remark === null) return;
    const data = await authFetch("http://localhost:5001/api/leave/approve", {
      method: "POST",
      body: JSON.stringify({ request_id: requestId, status, admin_remark: remark })
    });
    if (data?.success) refreshData();
  };

  const presentCount = attendance.filter(e => e.type === "IN").length;
  const suspiciousCount = attendance.filter(e => e.is_suspicious).length;
  const lateCount = attendance.filter(e => e.is_late === 1).length;

  return (
    <div className={styles.root}>
      <div className={styles.shell}>
        
        {/* 1. 顶部黑色卡片 - 对应首页黑色 Header */}
        <div className={styles.adminHeaderCard}>
          <div className={styles.headerTop}>
            <span className={styles.brand}>WORKTRACK PRO</span>
            <button className={styles.iconBtn} onClick={() => router.push("/")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
              </svg>
            </button>
          </div>
          <div className={styles.greetingText}>管理后台,</div>
          <div className={styles.usernameText}>管理员控制面板</div>
          <div className={styles.clockDisplay}>
            {lastUpdated ? `最后更新: ${lastUpdated.toLocaleTimeString()}` : "同步数据中..."}
          </div>
          
          <div className={styles.statusRow}>
            <div>
              <div className={styles.statMiniLabel}>当前在岗</div>
              <div className={styles.statMiniValue}>{presentCount}<span className={styles.statMiniUnit}>位员工</span></div>
            </div>
            {/* 修改：如果有迟到或风险，显示警告色 */}
            <div className={`${styles.dutyPill} ${suspiciousCount > 0 || lateCount > 0 ? styles.warning : styles.on}`}>
              <span className={styles.dutyDot} />
              {suspiciousCount > 0 || lateCount > 0 
                ? `${suspiciousCount} 风险 / ${lateCount} 迟到` 
                : "所有考勤正常"}
            </div>
          </div>
        </div>

        {/* 2. 功能导航栏 - 对应首页两个白块按钮 */}
        <div className={styles.navBar}>
          <button className={styles.navBtn} onClick={refreshData}>
            <span className={styles.navIcon}>🔄</span>
            刷新实时数据
          </button>
          <button className={styles.navBtn} style={{ opacity: 0.5 }}>
            <span className={styles.navIcon}>📂</span>
            导出月度报表
          </button>
        </div>

        {/* 3. 统计小卡片 - 对应首页三个白块 Stats */}
        <div className={styles.statsStrip}>
          <div className={styles.statTile}>
            <div className={styles.statTileLabel}>总员工</div>
            <div className={styles.statTileValue}>{attendance.length}</div>
          </div>
          <div className={styles.statTile}>
            <div className={styles.statTileLabel}>待审批</div>
            <div className={`${styles.statTileValue} ${styles.blue}`}>{pendingLeaves.length}</div>
          </div>
          <div className={styles.statTile}>
            <div className={styles.statTileLabel}>今日迟到</div>
            <div className={`${styles.statTileValue} ${lateCount > 0 ? styles.red : ''}`}>{lateCount}</div>
          </div>
        </div>

        {/* 4. 员工状态列表 - 对应首页历史记录卡片 */}
        <div className={styles.mainCard}>
          <div className={styles.cardHeader}>
            <span className={styles.cardTitle}>员工实时状态</span>
            <div className={styles.liveBadge}><span className={styles.liveDot} /> 实时</div>
          </div>
          
          <div className={styles.listContent}>
            {attendance.map((emp, i) => (
              <div className={styles.empRow} key={i}>
                <div className={styles.avatar}>{getInitials(emp.username)}</div>
                
                <div style={{ flex: 1 }}>
                  {/* 名字行：在这里加上迟到判断 */}
                  <div className={styles.empNameText}>
                    {emp.username} 
                    {/* ✅ 只要 is_late 是 1，就显示红色的 LATE */}
                    {Number(emp.is_late) === 1 && (
                      <span className={styles.lateTag}>LATE</span>
                    )}
                  </div>
                  
                  <div className={styles.empStatusSub}>
                    {emp.type ? (
                      <span className={emp.type === "IN" ? styles.textIn : styles.textOut}>
                        {emp.type === "IN" ? "已上班" : "已下班"} · {emp.status}
                      </span>
                    ) : "暂未打卡"}
                  </div>
                </div>

                <div className={styles.empTimeColumn}>
                  <div className={styles.empTimeText}>
                    {emp.punch_time ? new Date(emp.punch_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "--:--"}
                  </div>
                  {/* 风险标签保持不变 */}
                  {emp.is_suspicious === 1 && <span className={styles.warningTag}>风险</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 5. 请假审批 - 对应首页样式 */}
        <section className={styles.section}>
          <div className={styles.cardHeader}>
            <span className={styles.cardTitle}>待处理申请</span>
          </div>
          {pendingLeaves.length === 0 ? (
            <div className={styles.emptyState}>✓ 所有申请已处理完毕</div>
          ) : (
            pendingLeaves.map((req) => (
              <div key={req.id} className={styles.leaveCard}>
                <div className={styles.leaveCardTop}>
                  <span className={styles.leaveTypeBadge}>{req.type}</span>
                  <span className={styles.leaveDate}>
                    {new Date(req.start_date).toLocaleDateString()} - {new Date(req.end_date).toLocaleDateString()}
                  </span>
                </div>
                <div className={styles.leaveUserRow}>
                   <b>{req.username}</b> ({req.staff_id})
                </div>
                <div className={styles.leaveReasonBox}>{req.reason}</div>
                <div className={styles.leaveActions}>
                   <button className={styles.rejectBtn} onClick={() => handleAction(req.id, "Rejected")}>拒绝</button>
                   <button className={styles.approveBtn} onClick={() => handleAction(req.id, "Approved")}>批准</button>
                </div>
              </div>
            ))
          )}
        </section>

      </div>
    </div>
  );
}