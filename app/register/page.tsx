"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link'; // 记得引入 Link
import styles from './register.module.css';

export default function RegisterPage() {
  const [form, setForm] = useState({ username: '', staff_id: '', password: '' });
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleRegister = async () => {
    if (!form.username || !form.staff_id || !form.password) {
      alert("请填写完整信息");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("http://localhost:5001/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      
      if (data.success) {
        alert("🎉 注册成功！即将前往登录。");
        router.push("/login");
      } else {
        alert(data.message);
      }
    } catch (error) {
      alert("服务器连接失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.root}>
      <div className={styles.card}>
        <div className={styles.header}>
          <span className={styles.brand}>Join WorkTrack</span>
          <h1 className={styles.title}>创建新账号</h1>
        </div>

        <div className={styles.formGroup}>
          <input 
            className={styles.inputField} 
            placeholder="真实姓名 (Username)" 
            onChange={e => setForm({...form, username: e.target.value})} 
          />
          <input 
            className={styles.inputField} 
            placeholder="员工 ID (Staff ID)" 
            onChange={e => setForm({...form, staff_id: e.target.value})} 
          />
          <input 
            className={styles.inputField} 
            type="password" 
            placeholder="设置密码" 
            onChange={e => setForm({...form, password: e.target.value})} 
          />
          
          <button 
            onClick={handleRegister} 
            className={styles.registerBtn}
            disabled={loading}
          >
            {loading ? "提交中..." : "立即注册"}
          </button>
        </div>

        <div className={styles.linkArea}>
          已有账号？ 
          <Link href="/login" className={styles.link}>前往登录</Link>
        </div>
      </div>
    </div>
  );
}