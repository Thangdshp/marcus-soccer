import React, { useState, useEffect, useCallback } from 'react';
import { Card, Button, Select, Avatar, Tag, Modal, List, Divider, message } from 'antd';
import { UserOutlined, TrophyOutlined, CrownOutlined, ReloadOutlined } from '@ant-design/icons';
import { ref, onValue, set, remove } from 'firebase/database';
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

  const writeDraft = useCallback((draftData) => {
    const draftRef = ref(db, 'draft/current');
    return set(draftRef, { ...draftData, updatedAt: Date.now() });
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
      let rounds = Math.ceil(attendedPlayers.length / numTeams);
      
      for (let round = 0; round < rounds; round++) {
        if (round % 2 === 0) {
          // Forward: 0, 1
          for (let i = 0; i < numTeams; i++) {
            order.push(i);
          }
        } else {
          // Reverse: 1, 0
          for (let i = numTeams - 1; i >= 0; i--) {
            order.push(i);
          }
        }
      }
      return order;
    } else {
      // Round robin: A → B → C → D → A → B...
      const order = [];
      let rounds = Math.ceil(attendedPlayers.length / numTeams);
      
      for (let round = 0; round < rounds; round++) {
        for (let i = 0; i < numTeams; i++) {
          order.push(i);
        }
      }
      return order;
    }
  }, [attendedPlayers.length]);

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
      name: `Đội ${String.fromCharCode(65 + index)}` // A, B, C, D
    }));

    // Remove captains from available players
    const remaining = attendedPlayers.filter(p => 
      !captains.some(c => c.id === p.id || c.firebaseKey === p.firebaseKey)
    );

    const order = generatePickOrder(numberOfTeams);
    const draftData = {
      numberOfTeams,
      captains,
      teams: initialTeams,
      availablePlayers: remaining,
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
    writeDraft(draftData);
  };

  // Pick a player
  const pickPlayer = (player) => {
    const currentTeamIndex = pickOrder[currentTurn];
    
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
    const newAvailable = availablePlayers.filter(p => 
      p.id !== player.id && p.firebaseKey !== player.firebaseKey
    );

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
      captains,
      teams: newTeams,
      availablePlayers: newAvailable,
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
    if (captains.length >= numberOfTeams) {
      message.warning(`Chỉ được chọn tối đa ${numberOfTeams} đội trưởng!`);
      return;
    }
    
    if (captains.some(c => c.id === player.id || c.firebaseKey === player.firebaseKey)) {
      message.warning('Cầu thủ này đã được chọn làm đội trưởng!');
      return;
    }

    const newCaptains = [...captains, player];
    setCaptains(newCaptains);
    if (isAdmin) {
      writeDraft({
        numberOfTeams,
        captains: newCaptains,
        phase: 'setup',
        teams: [],
        availablePlayers: attendedPlayers,
        pickOrder: [],
        currentTurn: 0
      });
    }
  };

  // Remove captain
  const removeCaptain = (player) => {
    const newCaptains = captains.filter(c => 
      c.id !== player.id && c.firebaseKey !== player.firebaseKey
    );
    setCaptains(newCaptains);
    if (isAdmin) {
      writeDraft({
        numberOfTeams,
        captains: newCaptains,
        phase: 'setup',
        teams: [],
        availablePlayers: attendedPlayers,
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
  const canPickNow = !!(isAdmin || isCurrentCaptain);

  return (
    <div className="container">
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '30px' }}>
        <h1 style={{ color: '#fff', fontSize: '28px', fontWeight: 'bold', marginBottom: '8px' }}>
          Pick Tướng
        </h1>
        <p style={{ color: '#bfbfbf', fontSize: '14px', margin: 0 }}>
          Chế độ draft công bằng - Đội trưởng lần lượt chọn cầu thủ
        </p>
      </div>

      {/* Setup Phase */}
      {phase === 'setup' && (
        <div className="draft-setup">
          {/* Team Count Selection */}
          <div className="setup-section">
            <h3 style={{ color: '#fff', marginBottom: '15px', fontSize: '18px' }}>
              Thiết lập Draft
            </h3>
            
            <div style={{ 
              backgroundColor: '#1f1f1f', 
              padding: '20px', 
              borderRadius: '8px',
              border: '1px solid #434343',
              marginBottom: '25px'
            }}>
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
                  onChange={setNumberOfTeams}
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
                <div style={{ 
                  padding: '12px',
                  backgroundColor: '#1f1f1f',
                  border: '1px solid #ff4d4f',
                  borderRadius: '8px',
                  color: '#ff4d4f'
                }}>
                  Chỉ Admin mới có thể thiết lập draft
                </div>
              )}
            </div>
          </div>

          {/* Captain Selection */}
          <div className="captain-selection">
            <h4 style={{ 
              color: '#fff', 
              marginBottom: '15px',
              fontSize: '16px'
            }}>
              Chọn đội trưởng ({captains.length}/{numberOfTeams})
            </h4>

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
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', 
                gap: '12px' 
              }}>
                {attendedPlayers.map(player => {
                  const isCaptain = captains.some(c => 
                    c.id === player.id || c.firebaseKey === player.firebaseKey
                  );
                  
                  return (
                    <div
                      key={player.id || player.firebaseKey}
                      className="captain-card"
                      style={{
                        padding: '15px',
                        backgroundColor: isCaptain ? '#1f1f1f' : '#1f1f1f',
                        border: isCaptain ? '2px solid #1890ff' : '1px solid #434343',
                        borderRadius: '8px',
                        cursor: isAdmin ? 'pointer' : 'default',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                      onClick={() => {
                        if (!isAdmin) return;
                        if (isCaptain) {
                          removeCaptain(player);
                        } else {
                          addCaptain(player);
                        }
                      }}
                      onMouseEnter={(e) => {
                        if (isAdmin && !isCaptain) {
                          e.currentTarget.style.backgroundColor = '#2a2a2a';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isCaptain) {
                          e.currentTarget.style.backgroundColor = '#1f1f1f';
                        }
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Avatar 
                          size={48}
                          src={player.avatarUrl} 
                          icon={<UserOutlined />}
                          style={{
                            border: isCaptain ? '2px solid #1890ff' : '1px solid #434343'
                          }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ 
                            color: '#fff', 
                            fontWeight: '600',
                            fontSize: '15px',
                            marginBottom: '6px'
                          }}>
                            {player.name}
                            {isCaptain && <span style={{ color: '#1890ff' }}> (Đội trưởng)</span>}
                          </div>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <Tag 
                              color={getTierColor(player.tier)} 
                              style={{ 
                                margin: 0,
                                fontSize: '12px',
                                fontWeight: '500'
                              }}
                            >
                              Tier {player.tier}
                            </Tag>
                            <Tag 
                              color={getRoleColor(player.role)} 
                              style={{ 
                                margin: 0,
                                fontSize: '12px',
                                fontWeight: '500'
                              }}
                            >
                              {player.role}
                            </Tag>
                          </div>
                        </div>
                      </div>
                      
                      {isCaptain && (
                        <div style={{
                          position: 'absolute',
                          top: '8px',
                          right: '8px',
                          width: '20px',
                          height: '20px',
                          backgroundColor: '#1890ff',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}>
                          <span style={{ color: '#fff', fontSize: '12px' }}>✓</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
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
        <div className="draft-picking">
          {/* Current Turn Card */}
          <div style={{
            backgroundColor: '#1f1f1f',
            border: '2px solid #1890ff',
            borderRadius: '8px',
            padding: '20px',
            marginBottom: '25px',
            textAlign: 'center'
          }}>
            <div style={{ 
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
            
            <div style={{ 
              color: '#bfbfbf', 
              fontSize: '13px',
              marginBottom: '15px'
            }}>
              Còn lại {availablePlayers.length} cầu thủ • Lượt {currentTurn + 1}/{Math.min(pickOrder.length, attendedPlayers.length)}
            </div>

            <button
              className="add-player-btn"
              onClick={() => setPickModalVisible(true)}
              disabled={!canPickNow || availablePlayers.length === 0}
              style={{
                opacity: (!canPickNow || availablePlayers.length === 0) ? 0.5 : 1,
                cursor: (!canPickNow || availablePlayers.length === 0) ? 'not-allowed' : 'pointer'
              }}
            >
              Pick cầu thủ
            </button>
          </div>
        </div>
      )}

      {/* Teams Display */}
      {(phase === 'picking' || phase === 'completed') && (
        <div className="teams-display">
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: `repeat(auto-fit, minmax(280px, 1fr))`, 
            gap: '20px',
            marginBottom: '25px'
          }}>
            {teams.map((team, index) => {
              const isCurrentTeam = currentTeam && currentTeam.id === team.id;
              
              return (
                <div
                  key={team.id}
                  style={{
                    backgroundColor: '#1f1f1f',
                    border: isCurrentTeam ? '2px solid #1890ff' : '1px solid #434343',
                    borderRadius: '8px',
                    padding: '20px',
                    position: 'relative',
                    transition: 'all 0.3s ease'
                  }}
                >
                  {/* Team Header */}
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '10px',
                    marginBottom: '15px',
                    paddingBottom: '12px',
                    borderBottom: '1px solid #434343'
                  }}>
                    <span style={{ 
                      color: '#fff', 
                      fontSize: '16px', 
                      fontWeight: 'bold' 
                    }}>
                      {team.name}
                    </span>
                    <span style={{ 
                      color: '#8c8c8c', 
                      fontSize: '13px',
                      marginLeft: 'auto'
                    }}>
                      {team.players.length} người
                    </span>
                  </div>

                  {/* Current Turn Indicator */}
                  {isCurrentTeam && (
                    <div style={{
                      position: 'absolute',
                      top: '12px',
                      right: '12px',
                      backgroundColor: '#1890ff',
                      color: '#fff',
                      fontSize: '11px',
                      padding: '4px 8px',
                      borderRadius: '12px',
                      fontWeight: '600'
                    }}>
                      ĐANG CHỌN
                    </div>
                  )}

                  {/* Players List */}
                  <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                    {team.players.map((player, playerIndex) => (
                      <div 
                        key={player.id || player.firebaseKey}
                        style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          gap: '12px',
                          padding: '10px 0',
                          borderBottom: playerIndex < team.players.length - 1 ? '1px solid #333' : 'none'
                        }}
                      >
                        <Avatar 
                          size={36}
                          src={player.avatarUrl} 
                          icon={<UserOutlined />}
                          style={{ 
                            border: playerIndex === 0 ? '2px solid #1890ff' : '1px solid #434343'
                          }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ 
                            color: '#fff',
                            fontSize: '14px',
                            fontWeight: playerIndex === 0 ? '600' : '400',
                            marginBottom: '4px'
                          }}>
                            {player.name}
                            {playerIndex === 0 && <span style={{ color: '#1890ff' }}> (C)</span>}
                          </div>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <Tag 
                              size="small" 
                              color={getTierColor(player.tier)}
                              style={{ margin: 0, fontSize: '11px' }}
                            >
                              {player.tier}
                            </Tag>
                            <Tag 
                              size="small" 
                              color={getRoleColor(player.role)}
                              style={{ margin: 0, fontSize: '11px' }}
                            >
                              {player.role}
                            </Tag>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Completed Phase */}
      {phase === 'completed' && (
        <div style={{
          backgroundColor: '#1f1f1f',
          border: '2px solid #52c41a',
          borderRadius: '8px',
          padding: '30px',
          textAlign: 'center',
          marginBottom: '25px'
        }}>
          <h2 style={{ 
            color: '#52c41a', 
            margin: 0,
            fontSize: '24px',
            fontWeight: 'bold',
            marginBottom: '8px'
          }}>
            Draft hoàn thành!
          </h2>
          <p style={{ 
            color: '#fff',
            margin: 0,
            fontSize: '15px'
          }}>
            Đã chia thành {numberOfTeams} đội. Kết quả đã được lưu và đồng bộ!
          </p>
        </div>
      )}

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
        title={`Chọn cầu thủ cho ${currentTeam?.name}`}
        open={pickModalVisible}
        onCancel={() => setPickModalVisible(false)}
        footer={null}
        width={600}
        centered
      >
        <div style={{ maxHeight: '500px', overflowY: 'auto', marginTop: '20px' }}>
          {availablePlayers.length === 0 ? (
            <div style={{ 
              textAlign: 'center', 
              padding: '40px',
              color: '#8c8c8c'
            }}>
              Không còn cầu thủ nào để chọn
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {availablePlayers.map(player => (
                <div
                  key={player.id || player.firebaseKey}
                  style={{
                    padding: '15px',
                    backgroundColor: '#f5f5f5',
                    borderRadius: '12px',
                    cursor: canPickNow ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s ease',
                    border: '2px solid transparent'
                  }}
                  onClick={() => { if (canPickNow) pickPlayer(player); }}
                  onMouseEnter={(e) => {
                    if (!canPickNow) return;
                    e.target.style.backgroundColor = '#e6f7ff';
                    e.target.style.borderColor = '#1890ff';
                  }}
                  onMouseLeave={(e) => {
                    if (!canPickNow) return;
                    e.target.style.backgroundColor = '#f5f5f5';
                    e.target.style.borderColor = 'transparent';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Avatar 
                      size={44}
                      src={player.avatarUrl} 
                      icon={<UserOutlined />} 
                    />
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