import React, { useState, useEffect } from "react";
import { db, ref, set, onValue, remove, get, initializeDatabase, push, storage, storageRef, uploadBytes, getDownloadURL } from "../firebase";
import "../styles.css"; 
import { samplePlayers, getTierGradient, getTierImage } from '../data/players';
import PlayerStats from './PlayerStats';

export default function PlayerList() {
  const [players, setPlayers] = useState([]);
  const [name, setName] = useState("");
  const [tier, setTier] = useState("S");
  const [role, setRole] = useState("ATT");
  const [editingId, setEditingId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState("desc"); // Sắp xếp giảm dần mặc định
  const [imageFile, setImageFile] = useState(null);
  const [username, setUsername] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [isAdminFlag, setIsAdminFlag] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [touchedCard, setTouchedCard] = useState(null);
  const [activeTab, setActiveTab] = useState("list"); // "list" or "stats"
  const currentUser = React.useMemo(() => {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); } catch { return null; }
  }, []);
  const ROLE_ORDER_BASE = ["GK", "DEF", "MID", "ATT"];
  const ROLE_LABELS = { GK: "GOALKEEPERS", DEF: "DEFENDERS", MID: "MIDFIELDERS", ATT: "FORWARDS" };
  const DEFAULT_PLAYER_PLACEHOLDER = "https://images.unsplash.com/photo-1522778119026-d647f0596c20?q=80&w=800&auto=format&fit=crop";
  const [roleOrderAsc, setRoleOrderAsc] = useState(true);

  const readFileAsDataURL = (file) => new Promise((resolve, reject) => {
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    } catch (e) {
      reject(e);
    }
  });


  useEffect(() => {
    const playersRef = ref(db, "players");
    const unsubscribe = onValue(playersRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        // Chuyển đổi data thành array và thêm key vào mỗi player
        const playersArray = Object.entries(data).map(([key, player]) => ({
          ...player,
          firebaseKey: key // Lưu key của Firebase
        }));
        // Sắp xếp theo tier
        playersArray.sort((a, b) => 
          ["S", "A", "1", "2", "3", "4"].indexOf(a.tier) - 
          ["S", "A", "1", "2", "3", "4"].indexOf(b.tier)
        );
        setPlayers(playersArray);
      }
    });

    return () => unsubscribe();
  }, []);

  // Modal helpers
  const openAddModal = () => {
    setEditingId(null);
    setName("");
    setTier("S");
    setRole("ATT");
    setImageFile(null);
    setUsername("");
    setUserPassword("");
    setIsAdminFlag(false);
    setIsModalOpen(true);
  };
  const openEditModal = (player) => {
    setEditingId(player.firebaseKey);
    setName(player.name);
    setTier(player.tier);
    setRole(player.role || 'ATT');
    setImageFile(null);
    setUsername(player.username || player.name || "");
    setUserPassword(player.password || "");
    setIsAdminFlag(!!player.isAdmin);
    setIsModalOpen(true);
  };
  const closeModal = () => setIsModalOpen(false);

  const handleSave = async () => {
    if (!name.trim()) return;

    try {
      let photoURL = undefined;
      // If user selected an image, upload to Storage and get URL
      if (imageFile) {
        const isLocalhost = typeof window !== 'undefined' && window.location && window.location.hostname === 'localhost';
        if (isLocalhost) {
          // Tránh lỗi CORS khi dev local: lưu base64 trực tiếp
          photoURL = await readFileAsDataURL(imageFile);
        } else {
          try {
            const path = `player-images/${editingId || Date.now()}-${imageFile.name}`;
            const sref = storageRef(storage, path);
            const metadata = { contentType: imageFile.type || 'image/jpeg' };
            await uploadBytes(sref, imageFile, metadata);
            photoURL = await getDownloadURL(sref);
          } catch (uploadErr) {
            console.warn('Upload to Firebase Storage failed, falling back to inline base64.', uploadErr);
            // Fallback: embed image as base64 data URL (works offline, no CORS)
            photoURL = await readFileAsDataURL(imageFile);
          }
        }
      }
      if (editingId) {
        // Tìm player đang edit
        const player = players.find(p => p.firebaseKey === editingId);
        if (player) {
          const playerRef = ref(db, `players/${editingId}`);
          const updated = {
            ...player,
            name: name,
            tier: tier,
            team: `Tier ${tier}`,
            role: role || player.role || 'ATT'
          };
          // Admin có thể sửa username/password/isAdmin
          if (currentUser && currentUser.isAdmin) {
            if (username) updated.username = username;
            if (userPassword) updated.password = userPassword;
            updated.isAdmin = !!isAdminFlag;
          } else if (currentUser && (currentUser.username || '').toLowerCase() === (player.username || player.name || '').toLowerCase()) {
            // Cầu thủ sửa mật khẩu của chính mình
            if (userPassword) updated.password = userPassword;
          }
          if (photoURL) {
            updated.image = photoURL;
          } else if (typeof player.image !== 'undefined') {
            updated.image = player.image ?? null;
          }
          await set(playerRef, updated);
        }
      } else {
        // Thêm mới
        const playersRef = ref(db, "players");
        const newPlayerRef = push(playersRef);
        const newPlayer = {
          name: name,
          tier: tier,
          team: `Tier ${tier}`,
          role: role || 'ATT',
          stats: {
            SHO: 70,
            DRI: 70,
            PAS: 70,
            SPD: 70,
            STR: 70,
            DEF: 70,
          },
          overall: 70,
          present: false
        };
        // Admin có thể tạo tài khoản/role
        if (currentUser && currentUser.isAdmin) {
          newPlayer.username = username || name;
          newPlayer.password = userPassword || '1';
          newPlayer.isAdmin = !!isAdminFlag;
        }
        if (photoURL) newPlayer.image = photoURL;
        await set(newPlayerRef, newPlayer);
      }

      setName("");
      setTier("S");
      setRole("ATT");
      setEditingId(null);
      setImageFile(null);
      setUsername("");
      setUserPassword("");
      setIsAdminFlag(false);
      setIsModalOpen(false);
    } catch (error) {
      console.error('Error saving player:', error);
      alert('Có lỗi xảy ra khi lưu thông tin cầu thủ!');
    }
  };

  const handleDelete = (player) => {
    try {
      remove(ref(db, `players/${player.firebaseKey}`));
    } catch (error) {
      console.error('Error deleting player:', error);
      alert('Có lỗi xảy ra khi xóa cầu thủ!');
    }
  };


  const toggleSortOrder = () => {
    const newOrder = sortOrder === "desc" ? "asc" : "desc";
    setSortOrder(newOrder);
    const sortedPlayers = [...players].sort((a, b) => {
      const tierOrder = ["S", "A", "1", "2", "3", "4"];
      return newOrder === "desc"
        ? tierOrder.indexOf(a.tier) - tierOrder.indexOf(b.tier)
        : tierOrder.indexOf(b.tier) - tierOrder.indexOf(a.tier);
    });
    setPlayers(sortedPlayers);
  };

  const toggleRoleOrder = () => {
    setRoleOrderAsc(prev => !prev);
  };

  const updateAllPlayersData = async () => {
    try {
      const playersRef = ref(db, "players");
      const snapshot = await get(playersRef);
      const currentPlayers = snapshot.val();

      // Cập nhật tier cho từng cầu thủ
      const updates = {
        1: { tier: "S", team: "Tier S" },    // Kenny
        2: { tier: "S", team: "Tier S" },    // Roger
        3: { tier: "S", team: "Tier S" },    // Ryan
        4: { tier: "A", team: "Tier A" },    // Tiến Bry
        5: { tier: "A", team: "Tier A" },    // Tú Bri
        6: { tier: "A", team: "Tier A" },    // Timo
        7: { tier: "A", team: "Tier A" },    // Lino
        8: { tier: "1", team: "Tier 1" },    // Cương
        9: { tier: "1", team: "Tier 1" },    // Lâm
        10: { tier: "1", team: "Tier 1" },   // HuyKT
        11: { tier: "1", team: "Tier 1" },   // Đăng
        12: { tier: "1", team: "Tier 1" },   // Hùng
        13: { tier: "2", team: "Tier 2" },   // Drake
        14: { tier: "2", team: "Tier 2" },   // Marco
        15: { tier: "2", team: "Tier 2" },   // CTO
        16: { tier: "2", team: "Tier 2" },   // Harry
        17: { tier: "2", team: "Tier 2" },   // HuyHQ
        18: { tier: "2", team: "Tier 2" },   // ThomasP
        19: { tier: "3", team: "Tier 3" },   // Vũ
        20: { tier: "3", team: "Tier 3" },   // Bằng
        21: { tier: "3", team: "Tier 3" },   // Đại
        22: { tier: "3", team: "Tier 3" },   // Nhật
        23: { tier: "3", team: "Tier 3" },   // Marcus
        24: { tier: "4", team: "Tier 4" },   // Galacho
        25: { tier: "4", team: "Tier 4" },   // LinhNQ
        26: { tier: "4", team: "Tier 4" },   // LongLV
        27: { tier: "4", team: "Tier 4" },   // Misa
        28: { tier: "4", team: "Tier 4" },   // Ronaldo
      };

      // Cập nhật từng cầu thủ
      for (const [id, player] of Object.entries(currentPlayers)) {
        if (updates[player.id]) {
          const updatedPlayer = {
            ...player,
            ...updates[player.id]
          };
          await set(ref(db, `players/${id}`), updatedPlayer);
        }
      }

      alert('Đã cập nhật tier cho tất cả cầu thủ!');
    } catch (error) {
      console.error('Error updating players:', error);
      alert('Có lỗi xảy ra khi cập nhật tier!');
    }
  };

  return (
    <div className="container">
      <h1>Danh sách cầu thủ</h1>

      {/* Tab Navigation */}
      <div className="tab-navigation" style={{ 
        display: 'flex', 
        gap: '10px', 
        marginBottom: '20px',
        borderBottom: '1px solid #434343'
      }}>
        <button 
          className={`tab-btn ${activeTab === 'list' ? 'active' : ''}`}
          onClick={() => setActiveTab('list')}
          style={{
            padding: '10px 20px',
            border: 'none',
            backgroundColor: activeTab === 'list' ? '#1890ff' : 'transparent',
            color: '#fff',
            borderRadius: '8px 8px 0 0',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: activeTab === 'list' ? 'bold' : 'normal'
          }}
        >
          👥 Danh sách
        </button>
        <button 
          className={`tab-btn ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => setActiveTab('stats')}
          style={{
            padding: '10px 20px',
            border: 'none',
            backgroundColor: activeTab === 'stats' ? '#1890ff' : 'transparent',
            color: '#fff',
            borderRadius: '8px 8px 0 0',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: activeTab === 'stats' ? 'bold' : 'normal'
          }}
        >
          📊 Chỉ số cầu thủ
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'stats' ? (
        <PlayerStats />
      ) : (
        <>
          <div className="search-section">
            <input 
              type="text" 
              className="search-input"
                placeholder="Tìm kiếm cầu thủ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

      <div className="top-actions">
        <button className="sort-btn" onClick={toggleSortOrder}>
          Sắp xếp: {sortOrder === "desc" ? "Cao → Thấp" : "Thấp → Cao"}
        </button>
        <button className="sort-btn" onClick={toggleRoleOrder}>
          Sắp xếp vị trí: {roleOrderAsc ? "GK → DEF → MID → ATT" : "ATT → MID → DEF → GK"}
        </button>
        {(currentUser && currentUser.isAdmin) && (
          <button className="add-player-btn" onClick={openAddModal}>+ Thêm cầu thủ</button>
        )}
      </div>

      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2>{editingId ? "Sửa cầu thủ" : "Thêm cầu thủ"}</h2>
            <div className="modal-form">
              <input type="text" placeholder="Tên cầu thủ" value={name} onChange={(e) => setName(e.target.value)} />
              <select value={tier} onChange={(e) => setTier(e.target.value)}>
                <option value="S">Tier S</option>
                <option value="A">Tier A</option>
                <option value="1">Tier 1</option>
                <option value="2">Tier 2</option>
                <option value="3">Tier 3</option>
                <option value="4">Tier 4</option>
              </select>
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="GK">GK</option>
                <option value="DEF">DEF</option>
                <option value="MID">MID</option>
                <option value="ATT">ATT</option>
              </select>
              <input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files && e.target.files[0])} />
              {((currentUser && currentUser.isAdmin) || (!!editingId)) && (
                <>
                  {(currentUser && currentUser.isAdmin) && (
                    <input type="text" placeholder="Username" value={username} onChange={(e)=>setUsername(e.target.value)} />
                  )}
                  <input type="password" placeholder={currentUser && currentUser.isAdmin && !editingId ? "Password (mặc định 1)" : "Đổi mật khẩu (để trống nếu không đổi)"} value={userPassword} onChange={(e)=>setUserPassword(e.target.value)} />
                  {(currentUser && currentUser.isAdmin) && (
                    <label style={{display:'flex',alignItems:'center',gap:'8px'}}>
                      <input type="checkbox" checked={isAdminFlag} onChange={(e)=>setIsAdminFlag(e.target.checked)} /> Admin
                    </label>
                  )}
                </>
              )}
            </div>
            <div className="modal-actions">
              <button type="button" className="add-player-btn" onClick={handleSave}>Lưu</button>
              <button type="button" className="lock-btn" onClick={closeModal}>Hủy</button>
            </div>
          </div>
        </div>
      )}

      {(roleOrderAsc ? ROLE_ORDER_BASE : [...ROLE_ORDER_BASE].reverse()).map((rKey) => {
        const list = players
          .filter(p => (p.role || 'ATT') === rKey)
          .filter(p => {
            if (!searchQuery) return true;
            const query = searchQuery.toLowerCase();
            // Normalize Vietnamese text for search
            const normalizeText = (text) => text.toLowerCase()
              .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return normalizeText(p.name || '').includes(normalizeText(query)) ||
                   (p.tier || '').toLowerCase().includes(query) ||
                   (p.role || '').toLowerCase().includes(query);
          });
        if (!list.length) return null;
        return (
          <section key={rKey} className="role-section">
            <h2 className="role-heading">{ROLE_LABELS[rKey]}</h2>
            <div className={`role-divider role-${rKey.toLowerCase()}`}></div>
            <div className="player-grid-full">
              {list.map((player) => (
                <div 
                  key={player.firebaseKey || player.id}
                  className={`player-card-full ${touchedCard === player.firebaseKey ? 'touched' : ''}`}
                  onTouchStart={() => setTouchedCard(player.firebaseKey)}
                  onTouchEnd={() => setTimeout(() => setTouchedCard(null), 2000)}
                  onMouseLeave={() => setTouchedCard(null)}
                >
                  <img 
                    src={player.image || DEFAULT_PLAYER_PLACEHOLDER}
                    alt={player.name}
                    className="player-card-img"
                  />
                  <div className="player-card-overlay">
                    <div className="player-name">{player.name}</div>
                    <div className="player-meta">Tier {player.tier} · <span className={`role-badge role-${(player.role || 'ATT').toLowerCase()}`}>{player.role || 'ATT'}</span></div>
                  </div>
                  <div className="action-buttons overlay">
                    {((currentUser && currentUser.isAdmin) || (currentUser && (currentUser.username || '').toLowerCase() === (player.username || player.name || '').toLowerCase())) && (
                      <button 
                        className="edit-btn btn-icon" 
                        onClick={() => openEditModal(player)}
                        title="Sửa"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    )}
                    {(currentUser && currentUser.isAdmin) && (
                      <button 
                        className="delete-btn btn-icon" 
                        onClick={() => handleDelete(player)}
                        title="Xóa"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                          <polyline points="3,6 5,6 21,6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="m19,6v14a2,2 0 0,1 -2,2H7a2,2 0 0,1 -2,-2V6m3,0V4a2,2 0 0,1 2,-2h4a2,2 0 0,1 2,2v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <line x1="10" y1="11" x2="10" y2="17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          <line x1="14" y1="11" x2="14" y2="17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
        </>
      )}
    </div>
  );
}
