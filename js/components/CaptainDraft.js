import React, { useState, useEffect, useCallback } from 'react';
import { Card, Button, Select, Avatar, Tag, Modal, List, Divider, message } from 'antd';
import { UserOutlined, TrophyOutlined, CrownOutlined, ReloadOutlined } from '@ant-design/icons';
import { ref, onValue, set, update, remove } from 'firebase/database';
import { db } from '../firebase';
import { getTierImage } from '../data/players';

const { Option } = Select;

const CaptainDraft = () => {
  // States
  const [attendedPlayers, setAttendedPlayers] = useState([]);
  const [numberOfTeams, setNumberOfTeams] = useState(2);
  const [captains, setCaptains] = useState([]);
  const [availablePlayers, setAvailablePlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [currentTurn, setCurrentTurn] = useState(0);
  const [pickOrder, setPickOrder] = useState([]);
  const [phase, setPhase] = useState('setup'); // 'setup', 'picking', 'completed'
  const [pickModalVisible, setPickModalVisible] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  // Load attended players from Firebase (source of truth: players.present === true)
  useEffect(() => {
    const playersRef = ref(db, 'players');
    const unsubscribe = onValue(playersRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const playersArray = Object.entries(data).map(([key, player]) => ({
          ...player,
          firebaseKey: key
        }));
        const attended = playersArray.filter(p => !!p.present);
        setAttendedPlayers(attended);
        setAvailablePlayers(attended);
      } else {
        setAttendedPlayers([]);
        setAvailablePlayers([]);
      }
    });

    return () => unsubscribe();
  }, []);

  // Realtime subscribe to draft session
  useEffect(() => {
    const draftRef = ref(db, 'draft/current');
    const unsub = onValue(draftRef, (snapshot) => {
      const d = snapshot.val();
      if (!d) {
        // No active draft session
        setPhase('setup');
        setTeams([]);
        setPickOrder([]);
        setCurrentTurn(0);
        setAvailablePlayers(attendedPlayers);
        return;
      }

      if (typeof d.numberOfTeams === 'number') setNumberOfTeams(d.numberOfTeams);
      setCaptains(Array.isArray(d.captains) ? d.captains : []);
      setTeams(Array.isArray(d.teams) ? d.teams : []);
      setPhase(d.phase || 'setup');
      setPickOrder(Array.isArray(d.pickOrder) ? d.pickOrder : []);
      setCurrentTurn(typeof d.currentTurn === 'number' ? d.currentTurn : 0);
      setAvailablePlayers(Array.isArray(d.availablePlayers) ? d.availablePlayers : []);
    });
    return () => unsub();
  }, [attendedPlayers]);

  const writeDraft = useCallback((partialData, replaceAll = false) => {
    const draftRef = ref(db, 'draft/current');
    const payload = { ...partialData, updatedAt: Date.now() };
    return replaceAll ? set(draftRef, payload) : update(draftRef, payload);
  }, []);

  const serializePlayer = (p) => ({
    id: p?.id ?? null,
    firebaseKey: p?.firebaseKey ?? null,
    name: p?.name ?? '',
    username: p?.username ?? '',
    tier: p?.tier ?? '',
    role: p?.role ?? '',
    avatarUrl: p?.avatarUrl || p?.image || ''
  });

  const pickRandomUnique = useCallback((list, n) => {
    const arr = [...list];
    const winners = [];
    while (winners.length < n && arr.length > 0) {
      const i = Math.floor(Math.random() * arr.length);
      winners.push(arr.splice(i, 1)[0]);
    }
    return winners;
  }, []);



  // Load current user
  useEffect(() => {
    // Get current user from localStorage (same as other components)
    try {
      const userFromStorage = localStorage.getItem('currentUser');
      if (userFromStorage) {
        const userData = JSON.parse(userFromStorage);
        setCurrentUser(userData);
      }
    } catch (error) {
      console.error('Error loading current user:', error);
    }
  }, []);

  // Generate pick order based on number of teams
  const generatePickOrder = useCallback((numTeams) => {
    if (numTeams === 2) {
      // Snake draft: A → B → B → A → A → B...
      const order = [];
      let rounds = Math.ceil(availablePlayers.length / numTeams);
      
      for (let round = 0; round < rounds; round++) {
        if (round % 2 === 0) {
          // Forward: A, B
          order.push(0, 1);
        } else {
          // Reverse: B, A  
          order.push(1, 0);
        }
      }
      return order;
    } else {
      // Round robin: A → B → C → D → A → B...
      const order = [];
      let rounds = Math.ceil(availablePlayers.length / numTeams);
      
      for (let round = 0; round < rounds; round++) {
        for (let i = 0; i < numTeams; i++) {
          order.push(i);
        }
      }
      return order;
    }
  }, [availablePlayers.length]);

  // Start draft
  const startDraft = () => {
    if (captains.length !== numberOfTeams) {
      message.error(`Vui lòng chọn ${numberOfTeams} đội trưởng!`);
      return;
    }

    // Initialize teams with captains
    const initialTeams = captains.map((captain, index) => ({
      id: index,
      captain: captain,
      players: [captain],
      name: `Đội ${index + 1}` // 1, 2, 3, 4
    }));

    // Remove captains from available players
    const remaining = attendedPlayers.filter(p => 
      !captains.some(c => {
        const playerId = p.id || p.firebaseKey;
        const captainId = c.id || c.firebaseKey;
        return playerId === captainId;
      })
    );

    const order = generatePickOrder(numberOfTeams);
    console.log('=== DRAFT START DEBUG ===');
    console.log('Available players count:', availablePlayers.length);
    console.log('Number of teams:', numberOfTeams);
    console.log('Generated pick order:', order);
    console.log('First 10 picks:', order.slice(0, 10));
    const draftData = {
      numberOfTeams,
      captains: captains.map(serializePlayer),
      teams: initialTeams.map(t => ({
        ...t,
        captain: serializePlayer(t.captain),
        players: t.players.map(serializePlayer)
      })),
      availablePlayers: remaining.map(serializePlayer),
      pickOrder: order,
      currentTurn: 0,
      phase: 'picking'
    };

    // Update local state immediately
    setTeams(initialTeams);
    setAvailablePlayers(remaining);
    setPickOrder(order);
    setCurrentTurn(0);
    setPhase('picking');

    // Broadcast to everyone
    writeDraft(draftData, true);
  };

  // Pick a player
  const pickPlayer = (player) => {
    const currentTeamIndex = pickOrder[currentTurn];
    console.log(`Picking player: ${player.name}, Team: ${currentTeamIndex}, Turn: ${currentTurn}`);
    
    // Add player to current team
    const newTeams = teams.map((team, index) => {
      if (index === currentTeamIndex) {
        return {
          ...team,
          players: [...team.players, player]
        };
      }
      return team;
    });

    // Remove player from available list
    const newAvailable = availablePlayers.filter(p => {
      const playerId = p.id || p.firebaseKey;
      const selectedId = player.id || player.firebaseKey;
      return playerId !== selectedId;
    });

    const isContinue = currentTurn < pickOrder.length - 1 && newAvailable.length > 0;

    // Local state updates
    setTeams(newTeams);
    setAvailablePlayers(newAvailable);
    setPickModalVisible(false);
    if (isContinue) {
      setCurrentTurn(currentTurn + 1);
    } else {
      setPhase('completed');
    }

    // Broadcast
    writeDraft({
      numberOfTeams,
      captains: captains.map(serializePlayer),
      teams: newTeams.map(t => ({
        ...t,
        captain: serializePlayer(t.captain),
        players: t.players.map(serializePlayer)
      })),
      availablePlayers: newAvailable.map(serializePlayer),
      pickOrder,
      currentTurn: isContinue ? currentTurn + 1 : currentTurn,
      phase: isContinue ? 'picking' : 'completed'
    });

    if (!isContinue) {
      saveDraftResult(newTeams);
    }
  };

  // Save result to Firebase
  const saveDraftResult = async (finalTeams) => {
    try {
      const teamsData = finalTeams.map(team => team.players);
      
      await set(ref(db, 'teams'), {
        teams: teamsData,
        reservePlayers: [],
        teamCount: numberOfTeams,
        method: 'captain-draft'
      });

      // Also save to localStorage for Formation Builder
      localStorage.setItem('splitTeams', JSON.stringify(teamsData));
      
      message.success('Đã lưu kết quả chia đội!');
    } catch (error) {
      console.error('Error saving draft result:', error);
      message.error('Có lỗi khi lưu kết quả!');
    }
  };

  // Reset draft
  const resetDraft = () => {
    setCaptains([]);
    setTeams([]);
    setAvailablePlayers(attendedPlayers);
    setCurrentTurn(0);
    setPickOrder([]);
    setPhase('setup');
    setPickModalVisible(false);
    remove(ref(db, 'draft/current'));
  };

  // Add captain
  const addCaptain = (player) => {
    console.log('Adding captain:', player.name, 'Current captains:', captains.length);
    
    if (captains.length >= numberOfTeams) {
      message.warning(`Chỉ được chọn tối đa ${numberOfTeams} đội trưởng!`);
      return;
    }
    
    if (captains.some(c => {
      const playerId = player.id || player.firebaseKey;
      const captainId = c.id || c.firebaseKey;
      return playerId === captainId;
    })) {
      message.warning('Cầu thủ này đã được chọn làm đội trưởng!');
      return;
    }

    const newCaptains = [...captains, player];
    console.log('New captains:', newCaptains.map(c => c.name));
    setCaptains(newCaptains);
    if (isAdmin) {
      writeDraft({
        numberOfTeams,
        captains: newCaptains.map(serializePlayer),
        phase: 'setup',
        teams: [],
        availablePlayers: attendedPlayers.map(serializePlayer),
        pickOrder: [],
        currentTurn: 0
      });
    }
  };

  // Remove captain
  const removeCaptain = (player) => {
    const newCaptains = captains.filter(c => {
      const playerId = player.id || player.firebaseKey;
      const captainId = c.id || c.firebaseKey;
      return playerId !== captainId;
    });
    setCaptains(newCaptains);
    if (isAdmin) {
      writeDraft({
        numberOfTeams,
        captains: newCaptains.map(serializePlayer),
        phase: 'setup',
        teams: [],
        availablePlayers: attendedPlayers.map(serializePlayer),
        pickOrder: [],
        currentTurn: 0
      });
    }
  };

  // Get tier color
  const getTierColor = (tier) => {
    const colors = {
      'S': '#f50',
      'A': '#ff7a00', 
      'B': '#52c41a',
      'C': '#1890ff',
      'D': '#722ed1'
    };
    return colors[tier] || '#d9d9d9';
  };

  // Get role color
  const getRoleColor = (role) => {
    const colors = {
      'GK': '#722ed1',
      'DEF': '#52c41a', 
      'MID': '#1890ff',
      'ATT': '#f50'
    };
    return colors[role] || '#d9d9d9';
  };

  const currentTeam = phase === 'picking' && teams[pickOrder[currentTurn]];
  const isAdmin = currentUser && currentUser.isAdmin;
  
  // Debug log
  console.log('Current user:', currentUser);
  console.log('Is admin:', isAdmin);

  const isSameUser = (player, user) => {
    if (!player || !user) return false;
    if (player.id && user.id && player.id === user.id) return true;
    if (player.firebaseKey && user.firebaseKey && player.firebaseKey === user.firebaseKey) return true;
    const a = (player.username || player.name || '').toLowerCase();
    const b = (user.username || user.name || '').toLowerCase();
    return a && b && a === b;
  };

  const isCurrentCaptain = phase === 'picking' && currentTeam && isSameUser(currentTeam.captain, currentUser);
  const canPickNow = !!isCurrentCaptain; // Captain mới được pick (có thể là admin)

  // Helper function to get role order for sorting
  const getRoleOrder = (role) => {
    switch (role) {
      case 'GK': return 1;
      case 'DEF': return 2;
      case 'MID': return 3;
      case 'ATT': return 4;
      default: return 99; // Unknown roles go last
    }
  };

  return (
    <div className="draft-wrap">
      {/* Header */}
      <div className="draft-header-text">
        <h1>Pick Tướng</h1>
      </div>

      {/* Setup Phase */}
      {phase === 'setup' && (
        <div className="draft-setup draft-card">
          {/* Team Count Selection */}
          <div className="setup-section">
            <h3 className="draft-section-title">Thiết lập Draft</h3>
            
            <div>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ 
                  color: '#fff', 
                  display: 'block',
                  marginBottom: '8px',
                  fontSize: '14px',
                  fontWeight: '500'
                }}>
                  Số lượng đội:
                </label>
                <Select
                  value={numberOfTeams}
                  onChange={(value) => {
                    setNumberOfTeams(value);
                  }}
                  style={{ width: '100%', maxWidth: '200px' }}
                  size="large"
                  disabled={!isAdmin}
                >
                  <Option value={2}>2 đội</Option>
                  <Option value={3}>3 đội</Option>
                  <Option value={4}>4 đội</Option>
                </Select>
              </div>

              {!isAdmin && (
                <div className="draft-card" style={{ color: '#ff4d4f', borderColor: '#ff4d4f' }}>Chỉ Admin mới có thể thiết lập draft</div>
              )}
            </div>
          </div>

          {/* Captain Selection */}
          <div className="captain-selection">
            <h4 style={{ color: '#fff', marginBottom: '10px', fontSize: '16px' }}>Chọn đội trưởng ({captains.length}/{numberOfTeams})</h4>
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', 
              gap: '8px',
              marginBottom: '20px'
            }}>
              {attendedPlayers.map(p => {
                const isSelected = captains.some(c => (c.firebaseKey || c.id) === (p.firebaseKey || p.id));
                return (
                  <div
                    key={p.firebaseKey || p.id}
                    onClick={() => {
                      if (!isAdmin) return;
                      if (isSelected) {
                        const newCaptains = captains.filter(c => (c.firebaseKey || c.id) !== (p.firebaseKey || p.id));
                        setCaptains(newCaptains);
                      } else if (captains.length < numberOfTeams) {
                        const newCaptains = [...captains, p];
                        setCaptains(newCaptains);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px',
                      backgroundColor: isSelected ? 'rgba(24, 144, 255, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                      border: isSelected ? '1px solid #1890ff' : '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '6px',
                      cursor: isAdmin ? 'pointer' : 'not-allowed',
                      opacity: !isAdmin ? 0.5 : 1,
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <Avatar 
                      size={32} 
                      src={p.imageUrl || p.photoURL || p.image || p.avatarUrl} 
                      style={{ border: '2px solid rgba(255, 255, 255, 0.2)' }}
                    >
                      {p.name?.charAt(0) || 'P'}
                    </Avatar>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ 
                        color: '#fff', 
                        fontSize: '13px', 
                        fontWeight: '600',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {p.name}
                      </div>
                      <div style={{ 
                        color: '#8c8c8c', 
                        fontSize: '11px',
                        display: 'flex',
                        gap: '4px'
                      }}>
                        <span style={{ 
                          backgroundColor: getTierColor(p.tier),
                          color: '#fff',
                          padding: '1px 4px',
                          borderRadius: '3px',
                          fontSize: '10px'
                        }}>
                          {p.tier}
                        </span>
                        <span style={{ 
                          backgroundColor: getRoleColor(p.role),
                          color: '#fff',
                          padding: '1px 4px',
                          borderRadius: '3px',
                          fontSize: '10px'
                        }}>
                          {p.role}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {attendedPlayers.length === 0 ? (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                backgroundColor: '#1f1f1f',
                borderRadius: '8px',
                border: '1px solid #434343'
              }}>
                <div style={{ color: '#8c8c8c', fontSize: '16px' }}>
                  Chưa có cầu thủ nào điểm danh hôm nay
                </div>
                <div style={{ color: '#595959', fontSize: '14px', marginTop: '8px' }}>
                  Vui lòng vào trang "Điểm danh" để điểm danh trước
                </div>
              </div>
            ) : (
             <></>
            )}

            {/* Start Draft Button */}
            <div style={{ textAlign: 'center', marginTop: '30px' }}>
              <button
                className="add-player-btn"
                onClick={startDraft}
                disabled={!isAdmin || captains.length !== numberOfTeams || attendedPlayers.length === 0}
                style={{
                  opacity: (!isAdmin || captains.length !== numberOfTeams || attendedPlayers.length === 0) ? 0.5 : 1,
                  cursor: (!isAdmin || captains.length !== numberOfTeams || attendedPlayers.length === 0) ? 'not-allowed' : 'pointer'
                }}
              >
                Bắt đầu Draft
              </button>
              
              {captains.length !== numberOfTeams && isAdmin && (
                <div style={{ 
                  color: '#ff4d4f', 
                  fontSize: '13px', 
                  marginTop: '8px' 
                }}>
                  Cần chọn đủ {numberOfTeams} đội trưởng để bắt đầu
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Picking Phase */}
      {phase === 'picking' && (
          <div className="draft-picking draft-card highlight">
          {/* Current Turn Card */}
          <div className="draft-turn">
          <div className="draft-current-turn" style={{
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            gap: '12px',
            marginBottom: '12px'
          }}>
              <Avatar 
                size={40}
                src={currentTeam?.captain?.avatarUrl} 
                icon={<UserOutlined />}
                style={{ border: '2px solid #1890ff' }}
              />
              <div>
                <div style={{ 
                  color: '#fff', 
                  fontSize: '18px', 
                  fontWeight: 'bold' 
                }}>
                  Lượt: {currentTeam?.name}
                </div>
                <div style={{ 
                  color: '#bfbfbf', 
                  fontSize: '14px' 
                }}>
                  Đội trưởng: {currentTeam?.captain?.name}
                </div>
              </div>
            </div>
            
            <div className="meta">Còn lại {availablePlayers.length} cầu thủ • Lượt {currentTurn + 1}/{Math.min(pickOrder.length, attendedPlayers.length)}</div>

            <button
              className="add-player-btn"
              onClick={() => setPickModalVisible(true)}
              disabled={availablePlayers.length === 0}
              style={{
                opacity: availablePlayers.length === 0 ? 0.5 : 1,
                cursor: availablePlayers.length === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              {isAdmin && !isCurrentCaptain ? 'Xem cầu thủ còn lại' : 'Pick cầu thủ'}
            </button>
          </div>
        </div>
      )}
  {phase === 'completed' && (
        <>
          {/* Formation Preview Display - Moved to top */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '20px',
            marginBottom: '20px',
            minHeight: '300px'
          }}>
            {teams.map((team, index) => {
              // Calculate team score
              const teamScore = team.players.reduce((total, player) => {
                const tierValue = player.tier === 'S' ? 5 : player.tier === 'A' ? 4 : parseInt(player.tier) || 0;
                return total + tierValue;
              }, 0);

              // Group players by role
              const playersByRole = {
                GK: team.players.filter(p => p.role === 'GK'),
                DEF: team.players.filter(p => p.role === 'DEF'),
                MID: team.players.filter(p => p.role === 'MID'),
                ATT: team.players.filter(p => p.role === 'ATT')
              };

              return (
                <div key={team.id} className="pitch" style={{
                  background: 'radial-gradient(120% 120% at 50% 0%, rgba(16,185,129,.12), rgba(16,185,129,.02))',
                  border: '1px solid rgba(255,255,255,.08)',
                  borderRadius: '16px',
                  padding: '10px'
                }}>
                  {/* Team Header */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '8px'
                  }}>
                    <h3 style={{ 
                      color: '#fff', 
                      margin: 0, 
                      fontSize: '16px',
                      fontWeight: 'bold'
                    }}>
                      {team.name}
                    </h3>
                    <span style={{
                      color: '#8c8c8c',
                      fontSize: '12px',
                      backgroundColor: 'rgba(255, 255, 255, 0.1)',
                      padding: '4px 8px',
                      borderRadius: '12px'
                    }}>
                      {teamScore} điểm
                    </span>
                  </div>

                  {/* Formation Field */}
                  <div className="pitch-canvas" style={{
                    position: 'relative',
                    width: '100%',
                    minHeight: '300px',
                    height: '300px',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    background: '#0b1523',
                    boxShadow: 'inset 0 0 0 2px rgba(0,0,0,.4), 0 18px 36px rgba(0,0,0,.35)',
                    backgroundImage: 'url("../images/pitch-dark.jpg"), radial-gradient(120% 120% at 50% 0%, rgba(16,185,129,.12), rgba(16,185,129,.02))',
                    backgroundSize: 'cover, auto',
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'center'
                  }}>
                    {/* Field Markings */}
                    <div className="pitch-markings" style={{
                      position: 'absolute',
                      inset: '12px',
                      borderRadius: '12px',
                      pointerEvents: 'none'
                    }}>
                      <div style={{
                        position: 'absolute',
                        inset: '0',
                        border: '2px solid rgba(255,255,255,.8)',
                        borderRadius: '12px'
                      }} />
                      <div style={{
                        position: 'absolute',
                        left: '50%',
                        top: '0',
                        bottom: '0',
                        width: '2px',
                        backgroundColor: 'rgba(255,255,255,.8)',
                        transform: 'translateX(-50%)'
                      }} />
                      <div style={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        width: '60px',
                        height: '60px',
                        border: '2px solid rgba(255,255,255,.8)',
                        borderRadius: '50%',
                        transform: 'translate(-50%, -50%)'
                      }} />
                      
                      {/* Goal areas */}
                      <div style={{
                        position: 'absolute',
                        left: '0',
                        top: '20%',
                        bottom: '20%',
                        width: '80px',
                        border: '2px solid rgba(255,255,255,.8)',
                        borderRight: 'none',
                        borderTopLeftRadius: '12px',
                        borderBottomLeftRadius: '12px'
                      }} />
                      <div style={{
                        position: 'absolute',
                        right: '0',
                        top: '20%',
                        bottom: '20%',
                        width: '80px',
                        border: '2px solid rgba(255,255,255,.8)',
                        borderLeft: 'none',
                        borderTopRightRadius: '12px',
                        borderBottomRightRadius: '12px'
                      }} />
                    </div>

                    {/* Players */}
                    <div className="pitch-players" style={{
                      position: 'absolute',
                      inset: '0',
                      pointerEvents: 'none',
                      background: 'transparent',
                      border: 'none',
                      boxShadow: 'none'
                    }}>
                      {/* GK */}
                      {playersByRole.GK.map((player, idx) => {
                        // Sắp xếp để không đè lên nhau khi có nhiều người cùng role
                        const totalInRole = playersByRole.GK.length;
                        const availableHeight = 80; // Từ 10% đến 90%
                        const spacing = totalInRole > 1 ? availableHeight / (totalInRole - 1) : 0;
                        const y = totalInRole > 1 ? 10 + spacing * idx : 50; // Phân bố đều từ trên xuống dưới
                        
                        // Nếu có 5+ GK, chia thành 2 cột
                        let x = 15;
                        if (totalInRole >= 5) {
                          const column = idx % 2; // 0 hoặc 1
                          x = 12 + column * 8; // 2 cột: 12% và 20%
                        }
                        
                        return (
                          <div key={player.id || player.firebaseKey} className="player-chip with-avatar positioned" style={{
                            position: 'absolute',
                            left: `${x}%`,
                            top: `${y}%`,
                            transform: 'translate(-50%, -50%)',
                            pointerEvents: 'none',
                            background: 'transparent',
                            border: 'none',
                            boxShadow: 'none',
                            padding: '0',
                            margin: '0'
                          }}>
                          <div className="player-chip-avatar" style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #ffd700, #ffed4e)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '12px',
                            fontWeight: 'bold',
                            color: '#000',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                          }}>
                            GK
                          </div>
                          <div className="player-chip-name" style={{
                            color: '#fff',
                            fontSize: '10px',
                            fontWeight: 'bold',
                            textAlign: 'center',
                            marginTop: '2px',
                            textShadow: '1px 1px 2px rgba(0,0,0,0.8)',
                            minWidth: '60px',
                            maxWidth: '80px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}>
                            {player.name}
                          </div>
                        </div>
                        );
                      })}

                      {/* DEF */}
                      {playersByRole.DEF.map((player, idx) => {
                        // Sắp xếp để không đè lên nhau khi có nhiều người cùng role
                        const totalInRole = playersByRole.DEF.length;
                        const availableHeight = 80; // Từ 10% đến 90%
                        const spacing = totalInRole > 1 ? availableHeight / (totalInRole - 1) : 0;
                        const y = totalInRole > 1 ? 10 + spacing * idx : 50; // Phân bố đều từ trên xuống dưới
                        
                        // Nếu có 5+ DEF, chia thành 2 cột
                        let x = 35;
                        if (totalInRole >= 5) {
                          const column = idx % 2; // 0 hoặc 1
                          x = 30 + column * 10; // 2 cột: 30% và 40%
                        }
                        
                        return (
                          <div key={player.id || player.firebaseKey} className="player-chip with-avatar positioned" style={{
                            position: 'absolute',
                            left: `${x}%`,
                            top: `${y}%`,
                            transform: 'translate(-50%, -50%)',
                            pointerEvents: 'none',
                            background: 'transparent',
                            border: 'none',
                            boxShadow: 'none',
                            padding: '0',
                            margin: '0'
                          }}>
                            <div className="player-chip-avatar" style={{
                              width: '40px',
                              height: '40px',
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '12px',
                              fontWeight: 'bold',
                              color: '#fff',
                              boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                            }}>
                              DEF
                            </div>
                            <div className="player-chip-name" style={{
                              color: '#fff',
                              fontSize: '10px',
                              fontWeight: 'bold',
                              textAlign: 'center',
                              marginTop: '2px',
                              textShadow: '1px 1px 2px rgba(0,0,0,0.8)',
                              minWidth: '60px',
                              maxWidth: '80px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}>
                              {player.name}
                            </div>
                          </div>
                        );
                      })}

                      {/* MID */}
                      {playersByRole.MID.map((player, idx) => {
                        // Sắp xếp để không đè lên nhau khi có nhiều người cùng role
                        const totalInRole = playersByRole.MID.length;
                        const availableHeight = 80; // Từ 10% đến 90%
                        const spacing = totalInRole > 1 ? availableHeight / (totalInRole - 1) : 0;
                        const y = totalInRole > 1 ? 10 + spacing * idx : 50; // Phân bố đều từ trên xuống dưới
                        
                        // Nếu có 5+ MID, chia thành 2 cột
                        let x = 55;
                        if (totalInRole >= 5) {
                          const column = idx % 2; // 0 hoặc 1
                          x = 50 + column * 10; // 2 cột: 50% và 60%
                        }
                        
                        return (
                          <div key={player.id || player.firebaseKey} className="player-chip with-avatar positioned" style={{
                            position: 'absolute',
                            left: `${x}%`,
                            top: `${y}%`,
                            transform: 'translate(-50%, -50%)',
                            pointerEvents: 'none',
                            background: 'transparent',
                            border: 'none',
                            boxShadow: 'none',
                            padding: '0',
                            margin: '0'
                          }}>
                            <div className="player-chip-avatar" style={{
                              width: '40px',
                              height: '40px',
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '12px',
                              fontWeight: 'bold',
                              color: '#fff',
                              boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                            }}>
                              MID
                            </div>
                            <div className="player-chip-name" style={{
                              color: '#fff',
                              fontSize: '10px',
                              fontWeight: 'bold',
                              textAlign: 'center',
                              marginTop: '2px',
                              textShadow: '1px 1px 2px rgba(0,0,0,0.8)',
                              minWidth: '60px',
                              maxWidth: '80px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}>
                              {player.name}
                            </div>
                          </div>
                        );
                      })}

                      {/* ATT */}
                      {playersByRole.ATT.map((player, idx) => {
                        // Sắp xếp để không đè lên nhau khi có nhiều người cùng role
                        const totalInRole = playersByRole.ATT.length;
                        const availableHeight = 80; // Từ 10% đến 90%
                        const spacing = totalInRole > 1 ? availableHeight / (totalInRole - 1) : 0;
                        const y = totalInRole > 1 ? 10 + spacing * idx : 50; // Phân bố đều từ trên xuống dưới
                        
                        // Nếu có 5+ ATT, chia thành 2 cột
                        let x = 75;
                        if (totalInRole >= 5) {
                          const column = idx % 2; // 0 hoặc 1
                          x = 70 + column * 10; // 2 cột: 70% và 80%
                        }
                        
                        return (
                          <div key={player.id || player.firebaseKey} className="player-chip with-avatar positioned" style={{
                            position: 'absolute',
                            left: `${x}%`,
                            top: `${y}%`,
                            transform: 'translate(-50%, -50%)',
                            pointerEvents: 'none',
                            background: 'transparent',
                            border: 'none',
                            boxShadow: 'none',
                            padding: '0',
                            margin: '0'
                          }}>
                            <div className="player-chip-avatar" style={{
                              width: '40px',
                              height: '40px',
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, #f97316, #ea580c)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '12px',
                              fontWeight: 'bold',
                              color: '#fff',
                              boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
                            }}>
                              ATT
                            </div>
                            <div className="player-chip-name" style={{
                              color: '#fff',
                              fontSize: '10px',
                              fontWeight: 'bold',
                              textAlign: 'center',
                              marginTop: '2px',
                              textShadow: '1px 1px 2px rgba(0,0,0,0.8)',
                              minWidth: '60px',
                              maxWidth: '80px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}>
                              {player.name}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Formation Summary */}
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '11px',
                    color: '#8c8c8c',
                    marginTop: '8px'
                  }}>
                    <span>GK: {playersByRole.GK.length}</span>
                    <span>DEF: {playersByRole.DEF.length}</span>
                    <span>MID: {playersByRole.MID.length}</span>
                    <span>ATT: {playersByRole.ATT.length}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Completion Message */}
          {/* <div style={{
            backgroundColor: '#1f1f1f',
            border: '1px solid #52c41a',
            borderRadius: '6px',
            padding: '12px 16px',
            textAlign: 'center',
            marginBottom: '16px'
          }}>
            <div style={{ 
              color: '#52c41a', 
              margin: 0,
              fontSize: '14px',
              fontWeight: '600'
            }}>
              Draft hoàn thành! Đã chia thành {numberOfTeams} đội.
            </div>
          </div> */}
        </>
      )}
      {/* Teams Display */}
      {(phase === 'picking' || phase === 'completed') && (
        <div className="teams-display team-grid" style={{ 
          display: 'grid', 
          gridTemplateColumns: phase === 'completed' ? '1fr 1fr' : '1fr 1fr', 
          gap: '20px', 
          marginTop: '12px',
          width: '100%'
        }}>
          {teams.map((team, index) => {
            const isCurrentTeam = currentTeam && currentTeam.id === team.id;
            
            // Tính điểm cho team
            const teamScore = team.players.reduce((total, player) => {
              const tierValue = player.tier === 'S' ? 5 : player.tier === 'A' ? 4 : parseInt(player.tier) || 0;
              return total + tierValue;
            }, 0);

            // Sort players: Captain first, then by role (GK → DEF → MID → ATT)
            const captain = team.players[0]; // Captain is always first
            const otherPlayers = team.players.slice(1);
            
            const sortedOtherPlayers = [...otherPlayers].sort((a, b) => {
              const orderA = getRoleOrder(a.role);
              const orderB = getRoleOrder(b.role);
              if (orderA !== orderB) {
                return orderA - orderB;
              }
              // Secondary sort by name if roles are the same
              return a.name.localeCompare(b.name);
            });
            
            const playersToDisplay = [captain, ...sortedOtherPlayers];
            
            return (
              <div key={team.id} className={`team-card ${isCurrentTeam ? 'active' : ''}`}>
                  <div className="team-title">
                    <span>{team.name}</span>
                    <span style={{ color: '#8c8c8c', fontSize: '13px', marginLeft: 'auto' }}>
                      {phase === 'completed' ? `(${teamScore} điểm)` : `${team.players.length} người`}
                    </span>
                  </div>
                  {isCurrentTeam && (<div className="badge">ĐANG CHỌN</div>)}
                  <div className="team-player-list" style={{
                    display: phase === 'completed' ? 'grid' : 'grid',
                    gridTemplateColumns: phase === 'completed' ? '1fr' : '1fr',
                    gap: phase === 'completed' ? '6px' : '8px',
                    maxHeight: phase === 'completed' ? 'none' : '320px',
                    overflowY: phase === 'completed' ? 'visible' : 'auto'
                  }}>
                    {playersToDisplay.map((player, playerIndex) => (
                      <div key={player.id || player.firebaseKey} className="team-player-row" style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: phase === 'completed' ? '6px 8px' : '8px',
                        backgroundColor: phase === 'completed' ? 'rgba(255,255,255,.02)' : 'rgba(255,255,255,.04)',
                        border: phase === 'completed' ? '1px solid rgba(255,255,255,.04)' : '1px solid rgba(255,255,255,.06)',
                        borderRadius: phase === 'completed' ? '6px' : '10px'
                      }}>
                        <Avatar size={phase === 'completed' ? 32 : 36} src={player.avatarUrl} icon={<UserOutlined />} />
                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div>
                            <div style={{ 
                              color: '#fff',
                              fontSize: phase === 'completed' ? '13px' : '14px',
                              fontWeight: playerIndex === 0 ? '600' : '400',
                              marginBottom: phase === 'completed' ? '2px' : '4px'
                            }}>
                              {player.name}
                              {playerIndex === 0 && <span style={{ color: '#1890ff' }}> (C)</span>}
                            </div>
                            <div style={{ display: 'flex', gap: '4px' }}>
                              <Tag 
                                size="small" 
                                color={getRoleColor(player.role)}
                                style={{ margin: 0, fontSize: '10px' }}
                              >
                                {player.role}
                              </Tag>
                            </div>
                          </div>
                          {phase === 'completed' && (
                            <div style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              backgroundColor: getTierColor(player.tier),
                              color: '#fff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '11px',
                              fontWeight: 'bold'
                            }}>
                              {player.tier === 'S' ? 'S' : player.tier === 'A' ? 'A' : player.tier}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* Completed Phase */}
    

      {/* Reset Button */}
      {isAdmin && phase !== 'setup' && (
        <div style={{ textAlign: 'center' }}>
          <button
            className="lock-btn"
            onClick={resetDraft}
          >
            Reset Draft
          </button>
        </div>
      )}

      {/* Pick Modal */}
      <Modal
        title={
          <div style={{ textAlign: 'center', fontWeight: 800 }}>
            {isAdmin && !isCurrentCaptain ? `Xem cầu thủ còn lại - ${currentTeam?.name}` : `Chọn cầu thủ cho ${currentTeam?.name}`}
          </div>
        }
        open={pickModalVisible}
        onCancel={() => setPickModalVisible(false)}
        footer={null}
        width={700}
        centered
      >
        <div style={{ maxHeight: '540px', overflowY: 'auto', marginTop: '6px', paddingRight: '4px' }}>
          {isAdmin && !isCurrentCaptain && (
            <div style={{
              backgroundColor: '#1f1f1f',
              padding: '12px',
              borderRadius: '6px',
              marginBottom: '12px',
              border: '1px solid #434343'
            }}>
              <div style={{ color: '#fff', fontSize: '14px', fontWeight: '600' }}>
                Còn lại: {availablePlayers.length} cầu thủ
              </div>
              <div style={{ color: '#8c8c8c', fontSize: '12px', marginTop: '4px' }}>
                Chỉ đội trưởng mới được chọn
              </div>
            </div>
          )}
          {availablePlayers.length === 0 ? (
            <div style={{ 
              textAlign: 'center', 
              padding: '40px',
              color: '#8c8c8c'
            }}>
              Không còn cầu thủ nào để chọn
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {availablePlayers.map(player => (
                <div
                  key={player.id || player.firebaseKey}
                  className="picker-item-modern"
                  onClick={() => { 
                    if (canPickNow) {
                      pickPlayer(player);
                      setPickModalVisible(false);
                    }
                  }}
                  style={{
                    cursor: canPickNow ? 'pointer' : 'not-allowed',
                    opacity: canPickNow ? 1 : 0.6
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Avatar size={44} src={player.avatarUrl} icon={<UserOutlined />} />
                    <div style={{ flex: 1 }}>
                      <div style={{ 
                        fontWeight: '600',
                        fontSize: '15px',
                        marginBottom: '6px',
                        color: '#262626'
                      }}>
                        {player.name}
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <Tag 
                          color={getTierColor(player.tier)} 
                          style={{ margin: 0, fontWeight: '500' }}
                        >
                          Tier {player.tier}
                        </Tag>
                        <Tag 
                          color={getRoleColor(player.role)} 
                          style={{ margin: 0, fontWeight: '500' }}
                        >
                          {player.role}
                        </Tag>
                      </div>
                    </div>
                    <div style={{ 
                      color: '#1890ff',
                      fontSize: '14px',
                      fontWeight: 'bold'
                    }}>
                      CHỌN
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

    </div>
  );
};

export default CaptainDraft;