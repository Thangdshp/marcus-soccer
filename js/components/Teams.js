import React, { useState, useEffect, useMemo } from "react";
import styled from 'styled-components';
import { Button, Card, message } from 'antd';
import { DragDropContext, Droppable, Draggable } from 'react-beautiful-dnd';
import { db, ref, onValue, set } from "../firebase";
import "../styles.css";

const TeamsContainer = styled.div`
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;

  @media (max-width: 768px) {
    padding: 10px;
  }
`;

const PageTitle = styled.h1`
  text-align: center;
  font-size: 2.5em;
  margin: 40px 0 30px;
  color: #ffffff;
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 1px;
  position: relative;
  padding-bottom: 15px;
  text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.2);

  @media (max-width: 768px) {
    font-size: 2em;
    margin: 20px 0 25px;
  }

  @media (max-width: 480px) {
    font-size: 1.8em;
    margin: 15px 0 20px;
  }
`;

const ControlsContainer = styled.div`
  display: flex;
  justify-content: center;
  gap: 20px;
  margin-bottom: 30px;
  flex-wrap: wrap;

  @media (max-width: 768px) {
    gap: 10px;
    margin-bottom: 20px;
  }
`;

const StyledButton = styled(Button)`
  min-width: 150px;
  height: 40px;
  font-size: 1em;

  @media (max-width: 768px) {
    min-width: 130px;
    height: 36px;
    font-size: 0.9em;
  }

  @media (max-width: 480px) {
    min-width: 120px;
    height: 34px;
    font-size: 0.85em;
  }
`;

const TeamsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 20px;
  margin-top: 20px;

  @media (max-width: 1024px) {
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  }

  @media (max-width: 768px) {
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 15px;
  }

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
    gap: 10px;
  }
`;

const TeamCard = styled(Card)`
  background: linear-gradient(135deg, #001838, #0a2b5c);
  border-radius: 15px;
  overflow: hidden;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
  
  .ant-card-head {
    background: rgba(255, 255, 255, 0.1);
    border-bottom: 2px solid #1890ff;
    
    .ant-card-head-title {
      color: #fff;
      font-size: 1.2em;
      text-align: center;
    }
  }

  .ant-card-body {
    padding: 20px;
    
    @media (max-width: 768px) {
      padding: 15px;
    }
  }
`;

const PlayerList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  color: #fff;

  li {
    padding: 8px 12px;
    margin-bottom: 8px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 6px;
    display: flex;
    align-items: center;
    transition: all 0.3s ease;

    &:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    @media (max-width: 768px) {
      padding: 6px 10px;
      margin-bottom: 6px;
      font-size: 0.9em;
    }
  }
`;

const PlayerTier = styled.span`
  margin-left: auto;
  background: ${props => {
    switch (props.tier) {
      case 'S': return 'linear-gradient(135deg, #FFD700, #FFA500)';
      case 'A': return 'linear-gradient(135deg, #C0C0C0, #A9A9A9)';
      case 'B': return 'linear-gradient(135deg, #CD7F32, #8B4513)';
      default: return 'linear-gradient(135deg, #808080, #696969)';
    }
  }};
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 0.8em;
  font-weight: bold;
  color: white;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.3);

  @media (max-width: 768px) {
    padding: 2px 6px;
    font-size: 0.75em;
  }
`;

export default function Team() {
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [reservePlayers, setReservePlayers] = useState([]);
  const [teamCount, setTeamCount] = useState(2);
  const [warnings, setWarnings] = useState([]);
  const currentUser = React.useMemo(() => {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); } catch { return null; }
  }, []);

  // Chuyển tierPoints vào useMemo
  const tierPoints = useMemo(() => ({
    S: 9,
    A: 8,
    "1": 7,
    "2": 6.5,
    "3": 5.5,
    "4": 4,
  }), []); // Empty dependencies vì object này không thay đổi

  useEffect(() => {
    // Lắng nghe thay đổi của players và teams
    const playersRef = ref(db, "players");
    const teamsRef = ref(db, "teams");

    onValue(playersRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        const playerList = Object.entries(data)
          .map(([id, player]) => ({
            id,
            ...player,
            points: tierPoints[player.tier] || 0,
          }))
          .filter((player) => player.present);

        setPlayers(playerList);
      }
    });

    // Lắng nghe thay đổi của teams
    onValue(teamsRef, (snapshot) => {
      const data = snapshot.val();
      if (data) {
        setTeams(data.teams || []);
        setReservePlayers(data.reservePlayers || []);
        setTeamCount(data.teamCount || 2);
      }
    });
  }, [tierPoints]);

  // Hàm phân bổ cầu thủ theo tier vào các đội
  const distributeByTier = (tierList, teams, scores) => {
    tierList.forEach(player => {
      // Tìm đội có tổng điểm thấp nhất
      let bestTeamIndex = 0;
      let minScore = scores[0];
      
      for (let i = 1; i < teams.length; i++) {
        if (scores[i] < minScore) {
          minScore = scores[i];
          bestTeamIndex = i;
        }
      }
      
      // Thêm cầu thủ vào đội tốt nhất và cập nhật điểm
      teams[bestTeamIndex].push(player);
      scores[bestTeamIndex] += player.points;
    });
  };

  // Hàm cân bằng tất cả vai trò giữa các đội
  const balancePositions = (teams) => {
    const roles = ['GK', 'DEF', 'MID', 'ATT'];
    
    roles.forEach(role => {
      const roleCounts = teams.map(team => team.filter(p => p.role === role).length);
      const maxCount = Math.max(...roleCounts);
      const minCount = Math.min(...roleCounts);
      
      // Nếu chênh lệch quá lớn (>1), thực hiện hoán đổi
      if (maxCount - minCount > 1) {
        let swapped = true;
        while (swapped) {
          swapped = false;
          
          for (let i = 0; i < teams.length && !swapped; i++) {
            for (let j = i + 1; j < teams.length && !swapped; j++) {
              const team1Count = teams[i].filter(p => p.role === role).length;
              const team2Count = teams[j].filter(p => p.role === role).length;
              
              // Nếu đội i có nhiều hơn đội j ít nhất 2 người cùng role
              if (team1Count - team2Count >= 2) {
                // Tìm cầu thủ để hoán đổi (ưu tiên cùng tier, hoặc gần tier nhất)
                let bestSwap = null;
                let minTierDiff = Infinity;
                
                for (let p1 of teams[i]) {
                  if (p1.role === role) {
                    for (let p2 of teams[j]) {
                      if (p2.role !== role) {
                        const tierDiff = Math.abs(tierPoints[p1.tier] - tierPoints[p2.tier]);
                        if (tierDiff < minTierDiff) {
                          minTierDiff = tierDiff;
                          bestSwap = { p1, p2, team1: i, team2: j };
                        }
                      }
                    }
                  }
                }
                
                // Thực hiện hoán đổi tốt nhất
                if (bestSwap && minTierDiff <= 1.5) { // Chỉ swap nếu tier không chênh quá nhiều
                  const idx1 = teams[bestSwap.team1].indexOf(bestSwap.p1);
                  const idx2 = teams[bestSwap.team2].indexOf(bestSwap.p2);
                  teams[bestSwap.team1][idx1] = bestSwap.p2;
                  teams[bestSwap.team2][idx2] = bestSwap.p1;
                  swapped = true;
                }
              }
            }
          }
        }
      }
    });
  };

  // Thuật toán chia đội mới - ưu tiên tier trước
  const optimizeTeams = async (playerList, numTeams) => {
    if (!playerList || playerList.length === 0) return;
    
    setWarnings([]);
    const newWarnings = [];
    
    // Kiểm tra cảnh báo GK
    const gkCount = playerList.filter(p => p.role === 'GK').length;
    if (gkCount < numTeams) {
      newWarnings.push(`Thiếu thủ môn! Cần ${numTeams} GK, chỉ có ${gkCount}`);
    }
    
    // Bước 1: Chia cầu thủ theo tier
    const tierGroups = {
      'S': [],
      'A': [], 
      '1': [],
      '2': [],
      '3': [],
      '4': []
    };
    
    playerList.forEach(player => {
      if (tierGroups[player.tier]) {
        tierGroups[player.tier].push(player);
      }
    });
    
    // Shuffle từng tier để tạo random
    Object.keys(tierGroups).forEach(tier => {
      for (let i = tierGroups[tier].length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tierGroups[tier][i], tierGroups[tier][j]] = [tierGroups[tier][j], tierGroups[tier][i]];
      }
    });
    
    // Bước 2: Khởi tạo các đội và điểm số
    const finalTeams = Array(numTeams).fill().map(() => []);
    const teamScores = Array(numTeams).fill(0);
    
    // Bước 3: Phân bổ theo thứ tự tier từ cao xuống thấp
    const tierOrder = ['S', 'A', '1', '2', '3', '4'];
    
    tierOrder.forEach(tier => {
      if (tierGroups[tier].length > 0) {
        distributeByTier(tierGroups[tier], finalTeams, teamScores);
      }
    });
    
    // Bước 4: Cân bằng tất cả vai trò (GK, DEF, MID, ATT)
    balancePositions(finalTeams);
    
    setWarnings(newWarnings);
    
    // Lưu vào Firebase
    try {
      await set(ref(db, "teams"), {
        teams: finalTeams,
        reservePlayers: [],
        teamCount: numTeams
      });
      
      const teamScores = finalTeams.map((team, i) => 
        `Đội ${i + 1}: ${totalPoints(team).toFixed(1)} điểm (${team.length} người)`
      ).join(' | ');
      
      // Hiển thị thông tin phân bổ tier và vai trò
      const tierDistribution = finalTeams.map((team, i) => {
        const tierCount = {};
        team.forEach(p => {
          tierCount[p.tier] = (tierCount[p.tier] || 0) + 1;
        });
        return `Đội ${i + 1}: ${Object.entries(tierCount).map(([tier, count]) => `${tier}(${count})`).join(' ')}`;
      }).join(' | ');
      
      const roleDistribution = finalTeams.map((team, i) => {
        const roleCount = {};
        team.forEach(p => {
          roleCount[p.role] = (roleCount[p.role] || 0) + 1;
        });
        return `Đội ${i + 1}: ${['GK', 'DEF', 'MID', 'ATT'].map(role => 
          `${role}(${roleCount[role] || 0})`).join(' ')}`;
      }).join(' | ');
      
      // Lưu vào localStorage để Formation Builder có thể sync
      localStorage.setItem('splitTeams', JSON.stringify(finalTeams));
      
      // Bỏ các alert thành công
    } catch (error) {
      message.error('Có lỗi khi lưu đội!');
    }
  };
  
  // Kiểm tra tổng điểm đội
  const totalPoints = (team) => team.reduce((sum, p) => sum + p.points, 0);

  const handleReset = async () => {
    try {
      // Xóa teams trên Firebase
      await set(ref(db, "teams"), {
        teams: [],
        reservePlayers: [],
        teamCount: 2
      });
      setWarnings([]);
      message.warning('Đã reset danh sách đội');
    } catch (error) {
      message.error('Có lỗi khi reset đội!');
    }
  };

  // Xử lý drag & drop
  const handleOnDragEnd = async (result) => {
    const { destination, source, draggableId } = result;
    
    // Nếu không có destination hoặc vị trí không đổi
    if (!destination || 
        (destination.droppableId === source.droppableId && destination.index === source.index)) {
      return;
    }

    const newTeams = [...teams];
    const sourceTeamIndex = parseInt(source.droppableId.replace('team-', ''));
    const destTeamIndex = parseInt(destination.droppableId.replace('team-', ''));
    
    // Tìm cầu thủ được drag
    const draggedPlayer = newTeams[sourceTeamIndex].find(player => 
      `${player.id}-${player.name}` === draggableId
    );
    
    if (!draggedPlayer) return;

    // Xóa cầu thủ khỏi team nguồn
    newTeams[sourceTeamIndex] = newTeams[sourceTeamIndex].filter(player => 
      `${player.id}-${player.name}` !== draggableId
    );
    
    // Thêm cầu thủ vào team đích
    newTeams[destTeamIndex].splice(destination.index, 0, draggedPlayer);
    
    // Cập nhật Firebase
    try {
      await set(ref(db, "teams"), {
        teams: newTeams,
        reservePlayers: [],
        teamCount: teamCount
      });
      
      message.success(`Đã chuyển ${draggedPlayer.name} sang Đội ${destTeamIndex + 1}`);
    } catch (error) {
      message.error('Có lỗi khi chuyển cầu thủ!');
    }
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

  return (
    <TeamsContainer>
      <PageTitle>Chia đội tự động</PageTitle>
      
      {/* Hiển thị cảnh báo nếu có */}
      {warnings.length > 0 && (
        <div style={{ 
          background: 'rgba(239, 68, 68, 0.1)', 
          border: '1px solid #ef4444', 
          borderRadius: '8px', 
          padding: '12px', 
          marginBottom: '20px',
          color: '#fef2f2'
        }}>
          {warnings.map((warning, index) => (
            <div key={index}>⚠️ {warning}</div>
          ))}
        </div>
      )}
      
      <ControlsContainer>
        <StyledButton 
          type="primary"
          onClick={() => optimizeTeams(players, 2)}
          size="large"
          disabled={!(currentUser && currentUser.isAdmin)}
        >
          Chia 2 đội
        </StyledButton>
        
        <StyledButton 
          type="primary"
          onClick={() => optimizeTeams(players, 3)}
          size="large"
          disabled={!(currentUser && currentUser.isAdmin)}
        >
          Chia 3 đội
        </StyledButton>
        
        <StyledButton 
          type="primary"
          onClick={() => optimizeTeams(players, 4)}
          size="large"
          disabled={!(currentUser && currentUser.isAdmin)}
        >
          Chia 4 đội
        </StyledButton>
        
        <StyledButton 
          onClick={handleReset}
          danger
          size="large"
          disabled={!(currentUser && currentUser.isAdmin)}
        >
          Reset đội
        </StyledButton>
      </ControlsContainer>

      <DragDropContext onDragEnd={handleOnDragEnd}>
        <TeamsGrid>
          {teams.map((team, teamIndex) => {
            // Sort team theo position: GK → DEF → MID → ATT (chỉ cho hiển thị)
            const positionOrder = { 'GK': 1, 'DEF': 2, 'MID': 3, 'ATT': 4 };
            const sortedTeam = [...team].sort((a, b) => {
              return (positionOrder[a.role] || 5) - (positionOrder[b.role] || 5);
            });
            
            return (
              <TeamCard 
                key={teamIndex}
                title={`Đội ${teamIndex + 1} (${totalPoints(team).toFixed(1)} điểm)`}
              >
                <Droppable droppableId={`team-${teamIndex}`} isDropDisabled={!(currentUser && currentUser.isAdmin)}>
                  {(provided, snapshot) => (
                    <PlayerList
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      style={{
                        backgroundColor: snapshot.isDraggingOver ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                        minHeight: '50px',
                        transition: snapshot.isDraggingOver ? 'none' : 'background-color 0.15s ease'
                      }}
                    >
                      {sortedTeam.map((player, playerIndex) => {
                        // Tìm index gốc của player trong team chưa sort (cho drag & drop)
                        const originalIndex = team.findIndex(p => p.id === player.id && p.name === player.name);
                        return (
                          <Draggable 
                            key={`${player.id}-${player.name}`}
                            draggableId={`${player.id}-${player.name}`}
                            index={originalIndex} // Dùng originalIndex để drag & drop hoạt động đúng
                            isDragDisabled={!(currentUser && currentUser.isAdmin)}
                          >
                            {(provided, snapshot) => (
                              <li
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                style={{
                                  ...provided.draggableProps.style,
                                  backgroundColor: snapshot.isDragging ? 'rgba(99, 102, 241, 0.3)' : 'rgba(255, 255, 255, 0.05)',
                                  cursor: currentUser && currentUser.isAdmin ? 'grab' : 'default',
                                  opacity: snapshot.isDragging ? 0.9 : 1,
                                  userSelect: 'none',
                                  transition: snapshot.isDragging ? 'none' : 'all 0.2s ease'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <RoleBadge role={player.role} />
                                  <span>{player.name}</span>
                                </div>
                                <PlayerTier tier={player.tier}>{player.tier}</PlayerTier>
                              </li>
                            )}
                          </Draggable>
                        );
                      })}
                      {provided.placeholder}
                    </PlayerList>
                  )}
                </Droppable>
              </TeamCard>
            );
          })}
        </TeamsGrid>
      </DragDropContext>
    </TeamsContainer>
  );
}
