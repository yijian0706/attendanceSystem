"use client";

import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";

// 修复 Leaflet 默认图标在 Next.js 中不显示的问题
const blueIcon = new L.Icon({
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

// 自定义办公室图标 (红色)
const redIcon = new L.Icon({
  iconUrl: "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

// 自动缩放地图以包含两个点
function RecenterMap({ userLoc, officeLoc }: { userLoc: [number, number], officeLoc: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    // 只有当用户纬度不为 0 且办公室坐标有效时才缩放
    if (userLoc[0] !== 0 && officeLoc[0] !== 0) {
      try {
        const bounds = L.latLngBounds([userLoc, officeLoc]);
        map.fitBounds(bounds, { padding: [50, 50] }); 
      } catch (e) {
        console.error("Map fitBounds error:", e);
      }
    }
  }, [userLoc, officeLoc, map]);
  return null;
}

export default function Map({ userLoc, officeLoc }: { userLoc: { lat: number, lng: number }, officeLoc: [number, number] }) {
  // --- 关键修复：增加挂载状态检查 ---
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 如果还没挂载到客户端，返回一个占位符，避免 SSR 报错
  if (!mounted) {
    return <div style={{ height: "100%", width: "100%", background: "#f0f0f0" }} />;
  }
  // -----------------------------

  const userPosition: [number, number] = [userLoc.lat, userLoc.lng];

  return (
    <MapContainer 
      center={officeLoc} 
      zoom={13} 
      style={{ height: "100%", width: "100%" }}
      scrollWheelZoom={false} // 建议关闭，防止滑动页面时地图误滚
    >
      <TileLayer 
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" 
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />

      {/* 1. 办公室标记 (红色) */}
      <Marker position={officeLoc} icon={redIcon}>
        <Popup>🏢 办公室 (Office)</Popup>
      </Marker>

      {/* 2. 用户当前位置标记 (蓝色) */}
      {userLoc.lat !== 0 && (
        <Marker position={userPosition} icon={blueIcon}>
          <Popup>📍 你在这里 (Your Location)</Popup>
        </Marker>
      )}

      {/* 自动调整视角 */}
      <RecenterMap userLoc={userPosition} officeLoc={officeLoc} />
    </MapContainer>
  );
}