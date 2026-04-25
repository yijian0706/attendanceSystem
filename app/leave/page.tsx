"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import styles from "./leave.module.css";

export default function LeavePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  
  // 1. 更新初始状态，增加 type
  const [form, setForm] = useState({
    type: "MC", // 默认选中 MC
    start_date: "",
    end_date: "",
    reason: ""
  });

  const authFetch = useCallback(async (url: string, options: any = {}) => {
    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return null; }
    const res = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });
    if (res.status === 401) { router.push("/login"); return null; }
    return res.json();
  }, [router]);

  const fetchMyRequests = useCallback(async () => {
    const data = await authFetch("http://localhost:5001/api/leave/my-requests");
    if (data && data.success) setHistory(data.requests);
  }, [authFetch]);

  useEffect(() => { fetchMyRequests(); }, [fetchMyRequests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.start_date || !form.end_date || !form.reason) return alert("请填写完整信息");

    setLoading(true);
    const data = await authFetch("http://localhost:5001/api/leave/apply", {
      method: "POST",
      body: JSON.stringify(form) // 2. 这里会自动发送 type 字段
    });

    if (data && data.success) {
      alert("申请已提交！");
      setForm({ type: "MC", start_date: "", end_date: "", reason: "" });
      fetchMyRequests();
    }
    setLoading(false);
  };

  return (
    <div className={styles.root}>
      <div className={styles.shell}>
        <button className={styles.backBtn} onClick={() => router.push("/")}>
          ← 返回首页
        </button>

        <div className={styles.applyCard}>
          <h1 className={styles.title}>申请假条</h1>
          <form onSubmit={handleSubmit} className={styles.formGroup}>
            
            {/* 3. 新增：种类选择框 */}
            <div>
              <label className={styles.label}>请假种类</label>
              <select 
                className={styles.input}
                value={form.type}
                onChange={e => setForm({...form, type: e.target.value})}
              >
                <option value="MC">Medical Leave (MC)</option>
                <option value="AL">Annual Leave (AL)</option>
                <option value="Unpaid Leave">Unpaid Leave</option>
                <option value="Emergency Leave">Emergency Leave</option>
              </select>
            </div>

            <div>
              <label className={styles.label}>开始日期</label>
              <input 
                type="date" 
                className={styles.input}
                value={form.start_date}
                onChange={e => setForm({...form, start_date: e.target.value})}
              />
            </div>
            <div>
              <label className={styles.label}>结束日期</label>
              <input 
                type="date" 
                className={styles.input}
                value={form.end_date}
                onChange={e => setForm({...form, end_date: e.target.value})}
              />
            </div>
            <div>
              <label className={styles.label}>原因说明</label>
              <textarea 
                className={styles.input} 
                rows={3} 
                placeholder="请简单说明理由..."
                value={form.reason}
                onChange={e => setForm({...form, reason: e.target.value})}
              />
            </div>
            <button className={styles.submitBtn} disabled={loading}>
              {loading ? "提交中..." : "提交申请"}
            </button>
          </form>
        </div>

        {/* 历史记录列表 */}
        <div className={styles.historyCard}>
          <h2 className={styles.title}>我的申请记录</h2>
          {history.map((req) => (
            <div key={req.id} className={styles.requestItem}>
              <div className={styles.requestHeader}>
                <div>
                  {/* 4. 显示种类标签 */}
                  <span className={styles.typeBadge}>{req.type}</span>
                  <span className={styles.dateRange}>
                    {new Date(req.start_date).toLocaleDateString()} - {new Date(req.end_date).toLocaleDateString()}
                  </span>
                </div>
                <span className={`${styles.statusPill} ${styles[req.status.toLowerCase()]}`}>
                  {req.status}
                </span>
              </div>
              <p className={styles.reason}>{req.reason}</p>
              {req.admin_remark && <div className={styles.adminRemark}>回复：{req.admin_remark}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}