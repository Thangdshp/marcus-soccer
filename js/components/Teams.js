import React, { useState, useEffect, useMemo, useCallback } from "react";
import styled from 'styled-components';
import { Button, Card, message } from 'antd';
// Removed react-beautiful-dnd - using native HTML5 drag & drop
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
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 24px;
  margin-top: 24px;
  align-items: start;

  @media (max-width: 1024px) {
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 20px;
  }

  @media (max-width: 768px) {
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 18px;
  }

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
    gap: 16px;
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
    padding: 10px 14px;
    margin: 6px 0;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    transition: all 0.2s ease;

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
        const teams = data.teams || [];
        setTeams(teams);
        setReservePlayers(data.reservePlayers || []);
        setTeamCount(data.teamCount || 2);
        
        // Sync với localStorage cho Formation Builder (chỉ khi có teams)
        if (teams.length > 0) {
          const currentLocal = localStorage.getItem('splitTeams');
          const firebaseStr = JSON.stringify(teams);
          
          if (!currentLocal || currentLocal !== firebaseStr) {
            localStorage.setItem('splitTeams', firebaseStr);
          }
        }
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
  // Memoized total points để tránh tính toán lại
  const totalPoints = useCallback((team) => {
    return team.reduce((sum, p) => sum + p.points, 0);
  }, []);

  const handleReset = async () => {
    try {
      // Xóa teams trên Firebase
      await set(ref(db, "teams"), {
        teams: [],
        reservePlayers: [],
        teamCount: 2
      });
      
      // Clear localStorage for Formation Builder
      localStorage.removeItem('splitTeams');
      
      setWarnings([]);
      message.warning('Đã reset danh sách đội');
    } catch (error) {
      message.error('Có lỗi khi reset đội!');
    }
  };

  // Native HTML5 drag & drop state
  const [draggedPlayer, setDraggedPlayer] = useState(null);
  const [draggedFromTeam, setDraggedFromTeam] = useState(null);

  // Handle drag start
  const handleDragStart = useCallback((e, player, teamIndex) => {
    setDraggedPlayer(player);
    setDraggedFromTeam(teamIndex);
    
    // Set data for drag operation
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify({
      playerId: player.id,
      playerName: player.name,
      sourceTeam: teamIndex
    }));
    
    // Visual feedback
    e.currentTarget.style.opacity = '0.5';
    document.body.style.cursor = 'grabbing';
  }, []);

  // Handle drag end
  const handleDragEnd = useCallback((e) => {
    e.currentTarget.style.opacity = '1';
    document.body.style.cursor = 'default';
  }, []);

  // Handle drop
  const handleDrop = useCallback((e, dropTeamIndex) => {
    e.preventDefault();
    
    if (!draggedPlayer || draggedFromTeam === null) {
      return;
    }

    // Same team, no action needed
    if (draggedFromTeam === dropTeamIndex) {
      setDraggedPlayer(null);
      setDraggedFromTeam(null);
      return;
    }

    const newTeams = teams.map(t => [...t]);
    
    // Remove from source team
    newTeams[draggedFromTeam] = newTeams[draggedFromTeam].filter(p => 
      !(p.id === draggedPlayer.id && p.name === draggedPlayer.name)
    );
    
    // Add to destination team
    newTeams[dropTeamIndex].push(draggedPlayer);
    
    // Update state immediately
    setTeams(newTeams);
    
    // Save to localStorage for Formation Builder sync
    localStorage.setItem('splitTeams', JSON.stringify(newTeams));
    
    // Firebase update in background
    set(ref(db, "teams"), {
      teams: newTeams,
      reservePlayers: [],
      teamCount: teamCount
    }).catch(error => {
      console.error('Lỗi khi cập nhật Firebase:', error);
    });
    
    // Reset drag state
    setDraggedPlayer(null);
    setDraggedFromTeam(null);
  }, [draggedPlayer, draggedFromTeam, teams, teamCount]);

  // Handle drag over
  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  // Handle drag enter
  const handleDragEnter = useCallback((e) => {
    e.preventDefault();
  }, []);

  // Memoized sorted teams (simplified for native drag & drop)
  const sortedTeamsWithIndex = useMemo(() => {
    const positionOrder = { 'GK': 1, 'DEF': 2, 'MID': 3, 'ATT': 4 };
    return teams.map(team => {
      const sortedTeam = [...team].sort((a, b) => {
        return (positionOrder[a.role] || 5) - (positionOrder[b.role] || 5);
      });
      
      return { sortedTeam };
    });
  }, [teams]);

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

  // Native HTML5 Team Component
  const TeamComponent = React.memo(({ team, teamIndex, sortedTeam, currentUser, totalPoints }) => {
    const [isDragOver, setIsDragOver] = useState(false);

    const handleTeamDrop = useCallback((e) => {
      setIsDragOver(false);
      handleDrop(e, teamIndex);
    }, [teamIndex]);

    const handleTeamDragOver = useCallback((e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    }, []);

    const handleTeamDragEnter = useCallback((e) => {
      e.preventDefault();
      setIsDragOver(true);
    }, [teamIndex]);

    const handleTeamDragLeave = useCallback((e) => {
      // Only hide if leaving the container, not child elements
      if (!e.currentTarget.contains(e.relatedTarget)) {
        setIsDragOver(false);
      }
    }, [teamIndex]);

    return (
      <TeamCard 
        key={teamIndex}
        title={`Đội ${teamIndex + 1} (${totalPoints(team).toFixed(1)} điểm)`}
      >
        <PlayerList
          onDrop={handleTeamDrop}
          onDragOver={handleTeamDragOver}
          onDragEnter={handleTeamDragEnter}
          onDragLeave={handleTeamDragLeave}
          style={{
            backgroundColor: isDragOver ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
            minHeight: '120px',
            borderRadius: '12px',
            border: isDragOver ? '2px dashed rgba(59, 130, 246, 0.6)' : '2px dashed rgba(255, 255, 255, 0.1)',
            padding: '8px',
            transition: 'all 0.2s ease'
          }}
        >
          {sortedTeam.map((player, playerIndex) => (
            <DraggablePlayer
              key={`${player.id}-${player.name}-${playerIndex}`}
              player={player}
              teamIndex={teamIndex}
              currentUser={currentUser}
            />
          ))}
        </PlayerList>
      </TeamCard>
    );
  });

  // Native HTML5 Draggable Player
  const DraggablePlayer = React.memo(({ player, teamIndex, currentUser }) => {
    const canDrag = currentUser && currentUser.isAdmin;
    
    const handlePlayerDragStart = useCallback((e) => {
      handleDragStart(e, player, teamIndex);
    }, [player, teamIndex]);

    const handlePlayerDragEnd = useCallback((e) => {
      handleDragEnd(e);
    }, [player]);
    
    return (
      <li
        draggable={canDrag}
        onDragStart={canDrag ? handlePlayerDragStart : undefined}
        onDragEnd={canDrag ? handlePlayerDragEnd : undefined}
        style={{
          cursor: canDrag ? 'grab' : 'default',
          userSelect: 'none',
          padding: '10px 14px',
          margin: '6px 0',
          background: 'rgba(255, 255, 255, 0.05)',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: '44px',
          transition: 'all 0.2s ease',
          WebkitUserDrag: canDrag ? 'element' : 'none',
        }}
        onMouseEnter={(e) => {
          if (canDrag) {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
            e.currentTarget.style.cursor = 'grab';
          }
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
        }}
        onMouseDown={(e) => {
          if (canDrag) {
            e.currentTarget.style.cursor = 'grabbing';
          }
        }}
        onMouseUp={(e) => {
          if (canDrag) {
            e.currentTarget.style.cursor = 'grab';
          }
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <RoleBadge role={player.role} />
          <span style={{ pointerEvents: 'none' }}>{player.name}</span>
        </div>
        <PlayerTier tier={player.tier} style={{ pointerEvents: 'none' }}>{player.tier}</PlayerTier>
      </li>
    );
  });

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

      <TeamsGrid>
        {teams.map((team, teamIndex) => {
          const { sortedTeam } = sortedTeamsWithIndex[teamIndex];
          
          return (
            <TeamComponent
              key={teamIndex}
              team={team}
              teamIndex={teamIndex}
              sortedTeam={sortedTeam}
              currentUser={currentUser}
              totalPoints={totalPoints}
            />
          );
        })}
      </TeamsGrid>
    </TeamsContainer>
  );
}
