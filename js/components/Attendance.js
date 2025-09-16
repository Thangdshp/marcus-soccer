import React, { useState, useEffect } from "react";
import { db, ref, set, onValue } from "../firebase";
import "../styles.css"; // Giữ nguyên file CSS
import { getTierGradient, getTierImage } from '../data/players';

export default function Attendance() {
  const [players, setPlayers] = useState([]);
  const currentUser = React.useMemo(() => {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); } catch { return null; }
  }, []);

  // Lấy dữ liệu cầu thủ từ Firebase
  useEffect(() => {
    const playersRef = ref(db, "players");
    const unsubscribe = onValue(playersRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        // Chuyển đổi data thành array và thêm key vào mỗi player
        const playersArray = Object.entries(data).map(([key, player]) => ({
          ...player,
          firebaseKey: key
        }));
        // Sắp xếp theo tier
        const tierOrder = ["S", "A", "1", "2", "3", "4"];
        playersArray.sort((a, b) => 
          tierOrder.indexOf(a.tier) - tierOrder.indexOf(b.tier)
        );
        setPlayers(playersArray);
      }
    });

    return () => unsubscribe();
  }, []);

  // Hàm điểm danh
  const toggleAttendance = async (player) => {
    try {
      const playerRef = ref(db, `players/${player.firebaseKey}`);
      await set(playerRef, { 
        ...player,
        present: !player.present 
      });
    } catch (error) {
      console.error('Error updating attendance:', error);
      alert('Có lỗi xảy ra khi cập nhật điểm danh!');
    }
  };

  // Hàm Reset trạng thái điểm danh
  const resetAttendance = async () => {
    try {
      const updates = players.map(player => 
        set(ref(db, `players/${player.firebaseKey}`), { ...player, present: false })
      );
      await Promise.all(updates);
    } catch (error) {
      console.error('Error resetting attendance:', error);
      alert('Có lỗi xảy ra khi reset điểm danh!');
    }
  };

  // Render quick attendance card cho current user
  const renderQuickAttendanceCard = () => {
    // Tìm player theo nhiều cách: username, name, hoặc cả hai
    const myPlayer = players.find(p => {
      // Ưu tiên tìm theo username trước
      if (p.username && currentUser.username && p.username === currentUser.username) {
        return true;
      }
      // Nếu không có username, tìm theo name
      if (p.name && currentUser.name && p.name === currentUser.name) {
        return true;
      }
      // Fallback: tìm theo name trong currentUser.username
      if (p.name && currentUser.username && p.name === currentUser.username) {
        return true;
      }
      return false;
    });
    
    if (!myPlayer) {
      console.log('Không tìm thấy player cho:', currentUser);
      console.log('Available players:', players.map(p => ({name: p.name, username: p.username})));
      return null;
    }
    
    return (
      <div className="quick-attendance-section">
        <h3>Điểm danh nhanh</h3>
        <div className={`att-card quick-att-card ${myPlayer.present ? "is-present" : ""}`}>
          <div className="att-avatar">
            <img src={myPlayer.image || getTierImage(myPlayer.tier)} alt="avatar" />
          </div>
          <div className="att-info">
            <div className="att-name">{myPlayer.name}</div>
            <div className="att-sub">Tier {myPlayer.tier} - {myPlayer.role}</div>
          </div>
          <div className="att-actions">
            {(currentUser.isAdmin || 
              currentUser.username === myPlayer.username || 
              currentUser.name === myPlayer.name ||
              currentUser.username === myPlayer.name) && (
              <button
                className={`btn-check ${myPlayer.present ? "btn-present" : ""}`}
                onClick={() => toggleAttendance(myPlayer)}
              >
                {myPlayer.present ? "Đã điểm danh" : "Điểm danh"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="attendance-modern">
      <div className="attendance-header">
        <h1>Điểm danh cầu thủ</h1>
        
        {/* Quick attendance card cho bản thân */}
        {currentUser && renderQuickAttendanceCard()}
        <div className="attendance-actions">
          <div className="status">Đã điểm danh: {players.filter((p) => p.present).length}</div>
          {currentUser && currentUser.isAdmin && (
            <button className="reset-attendance" onClick={resetAttendance}>Reset trạng thái</button>
          )}
        </div>
      </div>

      {["S", "A", "1", "2", "3", "4"].map((tier) => (
        <section key={`tier-section-${tier}`} className="attendance-section">
          <h2 className="attendance-tier">Tier {tier}</h2>
          <div className="attendance-grid">
            {players
              .filter((player) => player.tier === tier)
              .map((player) => (
                <div key={player.firebaseKey} className={`att-card ${player.present ? "is-present" : ""}`}>
                  <div className="att-avatar">
                    <img src={player.image || getTierImage(player.tier)} alt="avatar" />
                  </div>
                  <div className="att-info">
                    <div className="att-name">{player.name}</div>
                    <div className="att-sub">Tier {player.tier}</div>
                  </div>
                  <div className="att-action">
                    {((currentUser && currentUser.isAdmin) || (currentUser && (currentUser.username || '').toLowerCase() === (player.username || player.name || '').toLowerCase())) && (
                      player.present ? (
                        <button className="btn-present" onClick={() => toggleAttendance(player)}>Đã điểm danh</button>
                      ) : (
                        <button className="btn-check" onClick={() => toggleAttendance(player)}>Điểm danh</button>
                      )
                    )}
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
