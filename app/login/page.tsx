"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link'; 
import styles from './login.module.css';

export default function LoginPage() {
  const [form, setForm] = useState({ staff_id: '', password: '' });
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async () => {
    if (!form.staff_id || !form.password) return;
    
    setLoading(true);
    try {
      const res = await fetch("http://localhost:5001/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      console.log(data);
      
      if (data.success) {
        localStorage.setItem("token", data.token); 
        localStorage.setItem("role", data.role); 
        localStorage.setItem("user_id", data.user.id);
        localStorage.setItem("username", data.user.username);
        
        console.log("Login Success! Role:", data.role);
        
        // 建议：如果登录的是管理员，直接跳去后台，或者跳首页
        router.push("/"); 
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
      <div className={styles.loginCard}>
        <div className={styles.header}>
          <span className={styles.brand}>WorkTrack System</span>
          <h1 className={styles.title}>员工登录</h1>
        </div>

        <div className={styles.formGroup}>
          <input 
            className={styles.inputField} 
            placeholder="员工 ID (Staff ID)" 
            value={form.staff_id}
            onChange={e => setForm({...form, staff_id: e.target.value})} 
          />
          <input 
            className={styles.inputField} 
            type="password" 
            placeholder="密码" 
            value={form.password}
            onChange={e => setForm({...form, password: e.target.value})} 
          />
          <button 
            onClick={handleLogin} 
            className={styles.loginBtn}
            disabled={loading}
          >
            {loading ? "验证中..." : "登录系统"}
          </button>
        </div>

        <div className={styles.linkArea}>
          没有账号？ 
          <Link href="/register" className={styles.link}>立即注册</Link>
        </div>

        <p className={styles.footerText}>
          请使用公司分配的 ID 登录
        </p>
      </div>
    </div>
  );
}