import React, { useEffect, useState } from "react";
import { db, ref, onValue } from "../firebase";

export default function LoginPage() {
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [password, setPassword] = useState("");
  const [showPlayerList, setShowPlayerList] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const playersRef = ref(db, "players");
    const unsub = onValue(playersRef, (snap) => {
      const data = snap.val() || {};
      const arr = Object.values(data).map(p => ({ 
        username: p.username || p.name || p.id, 
        password: p.password || "1", 
        isAdmin: !!p.isAdmin, 
        id: p.id, 
        firebaseKey: p.firebaseKey,
        name: p.name,
        imageUrl: p.imageUrl || p.photoURL || p.image || '',
        tier: p.tier,
        role: p.role
      }));

      setUsers(arr);
      if (!selectedUser && arr.length) setSelectedUser(arr[0]);
    });
    return () => unsub();
  }, []);

  const handleLogin = () => {
    if (!selectedUser) return alert("Vui lòng chọn cầu thủ");
    const pwd = password || "1";
    if ((selectedUser.password || "1") !== pwd) return alert("Sai mật khẩu");
    // Chỉ lưu thông tin cần thiết vào localStorage, bỏ mật khẩu
    const { password: _omit, ...safeUser } = selectedUser;
    localStorage.setItem("currentUser", JSON.stringify(safeUser));
    window.location.href = "/";
  };

  // Component hiển thị role badge
  const RoleBadge = ({ role }) => {
    const roleColors = {
      GK: '#10b981', // green
      DEF: '#3b82f6', // blue  
      MID: '#f59e0b', // yellow
      ATT: '#ef4444'  // red
    };
    
    return (
      <span style={{
        backgroundColor: roleColors[role] || '#6b7280',
        color: 'white',
        padding: '2px 6px',
        borderRadius: '6px',
        fontSize: '0.7em',
        fontWeight: 'bold',
        marginRight: '4px'
      }}>
        {role}
      </span>
    );
  };

  // Component hiển thị tier badge
  const TierBadge = ({ tier }) => {
    const tierColors = {
      'S': 'linear-gradient(135deg, #FFD700, #FFA500)',
      'A': 'linear-gradient(135deg, #C0C0C0, #A9A9A9)',
      '1': 'linear-gradient(135deg, #CD7F32, #8B4513)',
      '2': 'linear-gradient(135deg, #4A90E2, #357ABD)',
      '3': 'linear-gradient(135deg, #50C878, #40A060)',
      '4': 'linear-gradient(135deg, #808080, #696969)'
    };
    
    return (
      <span style={{
        background: tierColors[tier] || '#808080',
        color: 'white',
        padding: '2px 8px',
        borderRadius: '12px',
        fontSize: '0.8em',
        fontWeight: 'bold',
        textShadow: '1px 1px 2px rgba(0, 0, 0, 0.3)'
      }}>
        {tier}
      </span>
    );
  };

  return (
    <div className="container" style={{ maxWidth: 600 }}>
      <h1>Đăng nhập</h1>
      
      {/* Player Selection */}
      <div style={{ marginBottom: '20px' }}>
        <label style={{ 
          display: 'block', 
          marginBottom: '10px', 
          color: '#e9eef9', 
          fontWeight: 'bold' 
        }}>
          Chọn cầu thủ:
        </label>
        
        {/* Selected Player Display */}
        <div 
          onClick={() => setShowPlayerList(!showPlayerList)}
          style={{
            background: 'linear-gradient(135deg, #001838, #0a2b5c)',
            border: '1px solid rgba(99, 102, 241, 0.35)',
            borderRadius: '12px',
            padding: '12px',
            cursor: 'pointer',
            transition: 'all 0.3s ease',
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          {selectedUser ? (
            <>
              <div style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                border: '2px solid rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#374151',
                fontSize: '18px',
                overflow: 'hidden'
              }}>
                {selectedUser.imageUrl && selectedUser.imageUrl.trim() ? (
                  <img 
                    src={selectedUser.imageUrl} 
                    alt={selectedUser.name}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover'
                    }}
                    onError={(e) => {
                      console.log('Image load error for:', selectedUser.imageUrl);
                      e.target.style.display = 'none';
                      e.target.parentElement.innerHTML = '👤';
                    }}
                    onLoad={() => console.log('Image loaded successfully:', selectedUser.imageUrl)}
                  />
                ) : (
                  '👤'
                )}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ 
                  color: '#e9eef9', 
                  fontWeight: 'bold',
                  marginBottom: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  {selectedUser.name}
                  {selectedUser.isAdmin && (
                    <span style={{ 
                      background: '#ef4444', 
                      color: 'white', 
                      padding: '2px 6px', 
                      borderRadius: '4px', 
                      fontSize: '0.7em' 
                    }}>
                      ADMIN
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <RoleBadge role={selectedUser.role} />
                  <TierBadge tier={selectedUser.tier} />
                </div>
              </div>
              <span style={{ color: '#9ca3af' }}>
                {showPlayerList ? '▲' : '▼'}
              </span>
            </>
          ) : (
            <span style={{ color: '#9ca3af' }}>Chọn cầu thủ...</span>
          )}
        </div>

        {/* Player List Dropdown */}
        {showPlayerList && (
          <div style={{
            background: 'linear-gradient(135deg, #001838, #0a2b5c)',
            border: '1px solid rgba(99, 102, 241, 0.35)',
            borderRadius: '12px',
            marginTop: '8px',
            maxHeight: '300px',
            overflowY: 'auto',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)'
          }}>
            {/* Search input */}
            <div style={{ position: 'sticky', top: 0, background: 'rgba(0,0,0,0.25)', padding: '8px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên cầu thủ..."
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid rgba(255,255,255,0.15)',
                  background: 'rgba(0,0,0,0.25)',
                  color: '#e9eef9',
                  outline: 'none'
                }}
              />
            </div>

            {users
              .filter((u) => {
                if (!searchQuery.trim()) return true;
                const normalize = (s) => (s || "")
                  .toString()
                  .normalize('NFD')
                  .replace(/\p{Diacritic}+/gu, '')
                  .toLowerCase();
                return normalize(u.name).includes(normalize(searchQuery)) || normalize(u.username).includes(normalize(searchQuery));
              })
              .map((user, index) => (
              <div
                key={user.username}
                onClick={() => {
                  setSelectedUser(user);
                  setShowPlayerList(false);
                  setSearchQuery("");
                }}
                style={{
                  padding: '12px',
                  cursor: 'pointer',
                  borderBottom: index < users.length - 1 ? '1px solid rgba(255, 255, 255, 0.1)' : 'none',
                  transition: 'background-color 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  backgroundColor: selectedUser?.username === user.username ? 'rgba(99, 102, 241, 0.2)' : 'transparent'
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'}
                onMouseLeave={(e) => e.target.style.backgroundColor = selectedUser?.username === user.username ? 'rgba(99, 102, 241, 0.2)' : 'transparent'}
              >
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#374151',
                  fontSize: '14px',
                  overflow: 'hidden'
                }}>
                  {user.imageUrl && user.imageUrl.trim() ? (
                    <img 
                      src={user.imageUrl} 
                      alt={user.name}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }}
                      onError={(e) => {
                        console.log('Image load error for:', user.imageUrl);
                        e.target.style.display = 'none';
                        e.target.parentElement.innerHTML = '👤';
                      }}
                    />
                  ) : (
                    '👤'
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ 
                    color: '#e9eef9', 
                    fontWeight: 'bold',
                    marginBottom: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}>
                    {user.name}
                    {user.isAdmin && (
                      <span style={{ 
                        background: '#ef4444', 
                        color: 'white', 
                        padding: '1px 4px', 
                        borderRadius: '3px', 
                        fontSize: '0.6em' 
                      }}>
                        ADMIN
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <RoleBadge role={user.role} />
                    <TierBadge tier={user.tier} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Password Input */}
      <div className="modal-form">
        <input 
          type="password" 
          placeholder="Mật khẩu (mặc định 1)" 
          value={password} 
          onChange={(e) => setPassword(e.target.value)} 
          style={{ marginBottom: '16px' }}
        />
        <button 
          className="add-player-btn" 
          type="button" 
          onClick={handleLogin}
          disabled={!selectedUser}
          style={{ 
            opacity: selectedUser ? 1 : 0.6,
            cursor: selectedUser ? 'pointer' : 'not-allowed'
          }}
        >
          Đăng nhập
        </button>
      </div>
    </div>
  );
}


