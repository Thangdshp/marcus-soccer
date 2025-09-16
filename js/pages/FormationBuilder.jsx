import React from "react";
import { db, ref, onValue } from "../firebase";
import { DragDropContext, Droppable, Draggable } from "react-beautiful-dnd";

// Preset formations for 7-a-side. Rows are rendered from defense to attack; GK is back line
const FORMATION_PRESETS = {
  "3-1-2": [["GK"], ["DEF", "DEF", "DEF"], ["MID"], ["ATT", "ATT"]],
  "3-2-1": [["GK"], ["DEF", "DEF", "DEF"], ["MID", "MID"], ["ATT"]],
  "2-3-1": [["GK"], ["DEF", "DEF"], ["MID", "MID", "MID"], ["ATT"]],
  "2-2-2": [["GK"], ["DEF", "DEF"], ["MID", "MID"], ["ATT", "ATT"]],
};

const DEFAULT_SQUAD_SIZE = 7;

function makeBoard(id) {
  return {
    id,
    name: id === "board-1" ? "Đội A" : `Đội ${id.split("-")[1]}`,
    shirtColor: "#1e90ff",
    background: "image",
    formationKey: "3-1-2",
    // playerPositions: { playerId: { x: number, y: number } }
    playerPositions: {},
    // bench is list of playerIds
    bench: [],
  };
}

const roleBadgeClass = (role) => {
  const r = String(role || "").toUpperCase();
  if (r === "GK") return "role-badge role-gk";
  if (r === "DEF") return "role-badge role-def";
  if (r === "MID") return "role-badge role-mid";
  if (r === "ATT") return "role-badge role-att";
  return "role-badge";
};

export default function FormationBuilder() {
  const [players, setPlayers] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  // Removed squadSize - no longer needed
  const [boards, setBoards] = React.useState([makeBoard("board-1")]);
  const [selectedIds, setSelectedIds] = React.useState(new Set());
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [activeBoard, setActiveBoard] = React.useState(null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [draggedPlayer, setDraggedPlayer] = React.useState(null);
  const [dragOffset, setDragOffset] = React.useState({ x: 0, y: 0 });

  // Load saved formation on mount
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("formationBoards");
      console.log('Loading saved formation:', saved);
      if (saved) {
        const parsed = JSON.parse(saved);
        console.log('Parsed saved formation:', parsed);
        if (parsed && Array.isArray(parsed) && parsed.length > 0) {
          // Ensure each board has required properties
          const validBoards = parsed.map(board => ({
            ...makeBoard(board.id || "board-1"),
            ...board,
            playerPositions: board.playerPositions || {}
          }));
          console.log('Setting boards to:', validBoards);
          setBoards(validBoards);
        }
      }
    } catch (e) {
      console.log('Failed to load saved formation:', e);
    }
  }, []);

  React.useEffect(() => {
    const playersRef = ref(db, "players");
    const unsub = onValue(playersRef, (snap) => {
      const data = snap.val() || {};
      const arr = Object.entries(data).map(([key, p]) => ({
        id: key, // Use Firebase key as ID to avoid mismatch
        firebaseKey: key,
        name: p.name || p.username || p.id || "Unknown",
        number: p.number || "",
        role: (p.role || "ATT").toUpperCase(),
        avatarUrl: p.imageUrl || p.photoURL || p.image || "",
        tier: p.tier || "1",
      }));
      // Sort for consistent UX: GK, DEF, MID, ATT then by name
      const order = { GK: 0, DEF: 1, MID: 2, ATT: 3 };
      arr.sort((a, b) => {
        const ro = (order[a.role] ?? 9) - (order[b.role] ?? 9);
        return ro !== 0 ? ro : String(a.name).localeCompare(String(b.name));
      });
      setPlayers(arr);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Auto-save formation whenever boards change (but not on initial load)
  const [isInitialLoad, setIsInitialLoad] = React.useState(true);
  const [hideControls, setHideControls] = React.useState(false);
  
  React.useEffect(() => {
    if (!isInitialLoad && boards.length > 0) {
      const payload = boards.map((b) => ({
        id: b.id,
        name: b.name,
        shirtColor: b.shirtColor,
        background: b.background,
        formationKey: b.formationKey,
        playerPositions: b.playerPositions,
      }));
      console.log('Auto-saving formation:', payload);
      localStorage.setItem("formationBoards", JSON.stringify(payload));
    }
  }, [boards, isInitialLoad]);

  // Mark initial load as complete after a short delay
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setIsInitialLoad(false);
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  // Utilities
  const getBoardById = React.useCallback((boardId) => boards.find((b) => b.id === boardId), [boards]);

  const handleTogglePlayer = (playerId) => {
    setBoards((prev) => {
      const next = [...prev];
      const b = next[0];
      if (!b) return prev;
      const isInBench = b.bench.includes(playerId);
      if (isInBench) {
        b.bench = b.bench.filter((id) => id !== playerId);
        // Also remove from any occupied slot
        Object.keys(b.slotOccupancy).forEach((slotId) => {
          if (b.slotOccupancy[slotId] === playerId) delete b.slotOccupancy[slotId];
        });
      } else {
        b.bench = [...b.bench, playerId];
      }
      return next;
    });
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (n.has(playerId)) n.delete(playerId); else n.add(playerId);
      return n;
    });
  };

  const addBoard = () => {
    setBoards((prev) => [...prev, makeBoard(`board-${prev.length + 1}`)]);
  };

  const resetBoard = (boardId) => {
    setBoards((prev) => prev.map((b) => (b.id === boardId ? { ...b, playerPositions: {} } : b)));
  };

  const syncFromTeams = () => {
    try {
      // Lấy data từ localStorage của trang chia đội
      const teamsData = localStorage.getItem('splitTeams');
      if (!teamsData) {
        alert('Chưa có dữ liệu chia đội. Vui lòng vào trang "Chia đội tự động" trước!');
        return;
      }

      const teams = JSON.parse(teamsData);
      if (!teams || teams.length < 2) {
        alert('Cần ít nhất 2 đội để đồng bộ!');
        return;
      }

      // Logic tạo sân theo số đội với màu viền khác nhau
      let combinedTeams = [];
      let boardNames = [];
      let teamColors = [];
      
      if (teams.length === 2) {
        // 2 đội → 1 sân với tất cả cầu thủ
        combinedTeams = [
          [...teams[0], ...teams[1]]
        ];
        boardNames = ["Tất cả cầu thủ"];
        teamColors = [
          { team1: '#3B82F6', team2: '#EF4444' } // Blue vs Red
        ];
      } else if (teams.length === 3) {
        // 3 đội → 2 sân: (đội 1+2) và (đội 3)
        combinedTeams = [
          [...teams[0], ...teams[1]],
          [...teams[2]]
        ];
        boardNames = ["Đội 1 + Đội 2", "Đội 3"];
        teamColors = [
          { team1: '#3B82F6', team2: '#EF4444' }, // Blue vs Red
          { team1: '#10B981', team2: '#8B5CF6' }  // Green vs Purple
        ];
      } else if (teams.length === 4) {
        // 4 đội → 2 sân: (đội 1+2) và (đội 3+4)
        combinedTeams = [
          [...teams[0], ...teams[1]],
          [...teams[2], ...teams[3]]
        ];
        boardNames = ["Đội 1 + Đội 2", "Đội 3 + Đội 4"];
        teamColors = [
          { team1: '#3B82F6', team2: '#EF4444' }, // Blue vs Red
          { team1: '#10B981', team2: '#F59E0B' }  // Green vs Orange
        ];
      }
      
      // Đảm bảo có đủ sân
      const requiredBoards = combinedTeams.length;
      const currentBoards = [...boards];
      
      while (currentBoards.length < requiredBoards) {
        currentBoards.push(makeBoard(`board-${currentBoards.length + 1}`));
      }

      // Vị trí theo formation ngang - sử dụng toàn bộ mặt sân
      const getPositionForPlayer = (role, index, totalInRole, isSecondHalf = false) => {
        // Sử dụng toàn bộ chiều dọc sân (5% - 95%) và chia đều
        const availableHeight = 90; // Từ 5% đến 95%
        const spacing = availableHeight / (totalInRole + 1);
        const y = 5 + spacing * (index + 1); // Phân bố đều từ trên xuống dưới
        
        let x;
        if (isSecondHalf) {
          // Đội bên phải (nửa sân phải: 58-92%) - tránh xa vạch giữa
          switch (role) {
            case 'GK':
              x = 90; // Thủ môn ở cuối sân phải
              break;
            case 'DEF':
              x = 78; // Hậu vệ 
              break;
            case 'MID':
              x = 68; // Tiền vệ
              break;
            case 'ATT':
              x = 58; // Tiền đạo - cách vạch giữa 8%
              break;
            default:
              x = 72;
          }
        } else {
          // Đội bên trái (nửa sân trái: 8-42%) - tránh xa vạch giữa
          switch (role) {
            case 'GK':
              x = 10; // Thủ môn ở cuối sân trái
              break;
            case 'DEF':
              x = 22; // Hậu vệ
              break;
            case 'MID':
              x = 32; // Tiền vệ  
              break;
            case 'ATT':
              x = 42; // Tiền đạo - cách vạch giữa 8%
              break;
            default:
              x = 28;
          }
        }
        
        return { 
          x: Math.max(5, Math.min(95, x)), 
          y: Math.max(5, Math.min(95, y)) 
        };
      };

      const newBoards = currentBoards.slice(0, requiredBoards).map((board, boardIndex) => {
        const team = combinedTeams[boardIndex];
        if (!team) return board;

        const playerPositions = {};

        // Nếu chỉ có 1 sân (2 đội gộp) thì chia ra 2 bên
        if (requiredBoards === 1 && teams.length === 2) {
          console.log('=== DEBUG TEAM SYNC ===');
          console.log('Team 0:', teams[0]);
          console.log('Team 1:', teams[1]);
          
          // Kiểm tra GK distribution
          const team0GK = teams[0].filter(p => p.role === 'GK');
          const team1GK = teams[1].filter(p => p.role === 'GK');
          console.log('Team 0 GK:', team0GK.map(p => p.name));
          console.log('Team 1 GK:', team1GK.map(p => p.name));
          
          const boardColors = teamColors[boardIndex];
          
          // Chia team thành 2 nửa để đặt 2 bên vạch giữa
          [teams[0], teams[1]].forEach((subTeam, teamIndex) => {
            const isSecondHalf = teamIndex === 1; // Team 2 ở bên phải
            const teamColorClass = teamIndex === 0 ? 'team-blue' : 'team-red';
            console.log(`Processing team ${teamIndex + 1}, isSecondHalf:`, isSecondHalf, 'colorClass:', teamColorClass);
            
            const playersByRole = {
              'GK': [],
              'DEF': [],
              'MID': [],
              'ATT': []
            };

            subTeam.forEach(player => {
              const role = player.role || 'ATT';
              playersByRole[role].push(player);
            });

            // Sắp xếp từng role theo chiều dọc
            Object.keys(playersByRole).forEach(role => {
              const playersInRole = playersByRole[role];
              const totalInRole = playersInRole.length;

              playersInRole.forEach((player, index) => {
                const position = getPositionForPlayer(role, index, totalInRole, isSecondHalf);
                const playerId = player.firebaseKey || player.id || player.name;
                
                playerPositions[playerId] = {
                  x: position.x,
                  y: position.y,
                  teamColorClass: teamColorClass
                };
              });
            });
          });
        } else {
          // Cho trường hợp 3/4 đội (2 sân riêng)
          console.log(`=== Processing board ${boardIndex + 1} ===`);
          console.log('Combined team:', team);
          
          // Chia team thành 2 nửa để đặt 2 bên sân
          const midPoint = Math.ceil(team.length / 2);
          const firstHalf = team.slice(0, midPoint);
          const secondHalf = team.slice(midPoint);
          
          console.log('First half (left side):', firstHalf.map(p => p.name));
          console.log('Second half (right side):', secondHalf.map(p => p.name));

          // Xử lý nửa đầu (bên trái)
          const boardColors = teamColors[boardIndex];
          [firstHalf, secondHalf].forEach((halfTeam, halfIndex) => {
            const isSecondHalf = halfIndex === 1;
            const teamColorClass = halfIndex === 0 ? 
              (boardIndex === 0 ? 'team-blue' : 'team-green') : 
              (boardIndex === 0 ? 'team-red' : 'team-orange');
            
            const playersByRole = {
              'GK': [],
              'DEF': [],
              'MID': [],
              'ATT': []
            };

            halfTeam.forEach(player => {
              const role = player.role || 'ATT';
              playersByRole[role].push(player);
            });

            Object.keys(playersByRole).forEach(role => {
              const playersInRole = playersByRole[role];
              const totalInRole = playersInRole.length;

              playersInRole.forEach((player, index) => {
                const position = getPositionForPlayer(role, index, totalInRole, isSecondHalf);
                const playerId = player.firebaseKey || player.id || player.name;
                
                playerPositions[playerId] = {
                  x: position.x,
                  y: position.y,
                  teamColorClass: teamColorClass
                };
              });
            });
          });
        }

        return {
          ...board,
          name: boardNames[boardIndex],
          playerPositions
        };
      });

      setBoards(newBoards);
      alert(`Đã đồng bộ ${teams.length} đội vào ${requiredBoards} sân!`);
    } catch (error) {
      console.error('Lỗi đồng bộ:', error);
      alert('Có lỗi xảy ra khi đồng bộ dữ liệu!');
    }
  };

  const changeFormation = (boardId, formationKey) => {
    setBoards((prev) => prev.map((b) => (b.id === boardId ? { ...b, formationKey, slotOccupancy: {} } : b)));
  };

  const changeName = (boardId, name) => {
    setBoards((prev) => prev.map((b) => (b.id === boardId ? { ...b, name } : b)));
  };

  // Removed changeColor - no longer needed

  // Player picker modal helpers
  const openPicker = (boardId) => {
    console.log('Opening picker for board:', boardId);
    setActiveBoard(boardId);
    setPickerOpen(true);
  };

  const closePicker = () => {
    setPickerOpen(false);
    setActiveBoard(null);
    setSearchQuery("");
  };

  const assignPlayerToBoard = (playerId) => {
    console.log('=== ASSIGN PLAYER START ===');
    console.log('Player ID:', playerId);
    console.log('Active Board:', activeBoard);
    console.log('Current boards state:', boards);
    
    if (!activeBoard) {
      console.log('ERROR: No active board!');
      return;
    }
    
    // Direct state update with logging
    setBoards((prevBoards) => {
      console.log('Previous boards:', prevBoards);
      
      const updatedBoards = prevBoards.map((board) => {
        if (board.id === activeBoard) {
          const newPositions = { ...board.playerPositions };
          
          // Clear this player from all boards first
          prevBoards.forEach((b) => {
            if (b.playerPositions && b.playerPositions[playerId]) {
              delete newPositions[playerId];
            }
          });
          
          // Add player to target board
          const randomX = 40 + Math.random() * 20; // 40-60%
          const randomY = 40 + Math.random() * 20; // 40-60%
          newPositions[playerId] = { x: randomX, y: randomY };
          
          console.log('Updated board positions:', newPositions);
          
          return {
            ...board,
            playerPositions: newPositions
          };
        }
        return board;
      });
      
      console.log('Final updated boards:', updatedBoards);
      return updatedBoards;
    });
    
    console.log('=== ASSIGN PLAYER END ===');
    closePicker();
  };

  const removePlayerFromBoard = (boardId, playerId) => {
    setBoards((prev) => prev.map((b) => {
      if (b.id !== boardId) return b;
      const pos = { ...b.playerPositions };
      delete pos[playerId];
      return { ...b, playerPositions: pos };
    }));
  };

  // Free-form drag handlers
  const handleMouseDown = (e, boardId, playerId) => {
    e.preventDefault();
    const rect = e.currentTarget.closest('.pitch-canvas').getBoundingClientRect();
    const playerRect = e.currentTarget.getBoundingClientRect();
    
    setDraggedPlayer({ boardId, playerId });
    setDragOffset({
      x: e.clientX - playerRect.left - playerRect.width / 2,
      y: e.clientY - playerRect.top - playerRect.height / 2
    });
  };

  const handleMouseMove = React.useCallback((e) => {
    if (!draggedPlayer) return;
    
    const canvas = document.querySelector(`[data-board-id="${draggedPlayer.boardId}"] .pitch-canvas`);
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - dragOffset.x - rect.left) / rect.width) * 100;
    const y = ((e.clientY - dragOffset.y - rect.top) / rect.height) * 100;
    
    // Constrain to pitch bounds
    const clampedX = Math.max(5, Math.min(95, x));
    const clampedY = Math.max(5, Math.min(95, y));
    
    setBoards((prev) => prev.map((b) => {
      if (b.id !== draggedPlayer.boardId) return b;
      return {
        ...b,
        playerPositions: {
          ...b.playerPositions,
          [draggedPlayer.playerId]: { 
            ...b.playerPositions[draggedPlayer.playerId],
            x: clampedX, 
            y: clampedY 
          }
        }
      };
    }));
  }, [draggedPlayer, dragOffset]);

  const handleMouseUp = React.useCallback(() => {
    setDraggedPlayer(null);
    setDragOffset({ x: 0, y: 0 });
  }, []);

  React.useEffect(() => {
    if (draggedPlayer) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [draggedPlayer, handleMouseMove, handleMouseUp]);

  // Removed saveToLocal - auto-save now

  const playerById = React.useMemo(() => {
    const m = new Map();
    players.forEach((p) => m.set(p.id, p));
    console.log('Player mapping:', m);
    return m;
  }, [players]);

  const FormationPitch = ({ board }) => {
    return (
      <div className="pitch" data-bg={board.background} data-board-id={board.id}>
        <div className="pitch-controls">
          <input
            aria-label="Tên đội"
            className="pitch-input"
            value={board.name}
            onChange={(e) => changeName(board.id, e.target.value)}
            placeholder="Tên đội"
          />
          <button 
            onClick={() => openPicker(board.id)}
            style={{ 
              backgroundColor: '#4CAF50',
              color: 'white'
            }}
          >
            Thêm cầu thủ
          </button>
          <button 
            onClick={() => resetBoard(board.id)}
            style={{ 
              backgroundColor: '#0B234F',
              color: 'white'
            }}
          >
            Reset
          </button>
          <button 
            onClick={() => setHideControls(!hideControls)}
            style={{ 
              backgroundColor: '#0B234F',
              color: 'white'
            }}
          >
            {hideControls ? 'Hiện controls' : 'Ẩn controls'}
          </button>
        </div>
        <div className="pitch-canvas" data-bg={board.background}>
          <div className="pitch-markings">
            <div className="field-border" />
            <div className="center-line" />
            <div className="center-circle" />
            <div className="penalty-box top" />
            <div className="goal-box top" />
            <div className="penalty-spot top" />
            <div className="penalty-arc top" />
            <div className="penalty-box bottom" />
            <div className="goal-box bottom" />
            <div className="penalty-spot bottom" />
            <div className="penalty-arc bottom" />
          </div>
          <div className="pitch-players">
            {board.playerPositions && Object.entries(board.playerPositions).map(([playerId, pos]) => {
              console.log('=== RENDER PLAYER ===');
              console.log('Player ID:', playerId);
              console.log('Position:', pos);
              console.log('Team Color Class:', pos.teamColorClass);
              console.log('All players:', players);
              console.log('Player map:', playerById);
              
              const player = playerById.get(playerId);
              console.log('Found player:', player);
              
              if (!player) {
                console.log('ERROR: Player not found in map for ID:', playerId);
                // Try to find by alternate methods
                const altPlayer = players.find(p => p.id === playerId || p.firebaseKey === playerId);
                console.log('Alternative player search:', altPlayer);
                if (!altPlayer) return null;
                
              return (
                <div
                  key={playerId}
                  className={`player-chip with-avatar positioned ${pos.teamColorClass || ''}`}
                  style={{
                    left: `${pos.x}%`,
                    top: `${pos.y}%`,
                    cursor: draggedPlayer?.playerId === playerId ? 'grabbing' : 'grab'
                  }}
                >
                    <div 
                      className="player-chip-avatar placeholder"
                      onMouseDown={(e) => handleMouseDown(e, board.id, playerId)}
                      title="Kéo để di chuyển"
                      style={{ cursor: 'grab' }}
                    >
                      👤
                    </div>
                    <div className="player-chip-text">
                      <div className="player-chip-name">{altPlayer.name}</div>
                      <div className="player-chip-meta">
                        <span className="tier-badge-mini">Tier {altPlayer.tier}</span>
                      </div>
                    </div>
                    {!hideControls && (
                      <button 
                        className="remove-player" 
                        onClick={() => removePlayerFromBoard(board.id, playerId)}
                        title="Xóa khỏi sân"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              }
              return (
                <div
                  key={playerId}
                  className={`player-chip with-avatar positioned ${pos.teamColorClass || ''}`}
                  style={{
                    left: `${pos.x}%`,
                    top: `${pos.y}%`,
                    cursor: draggedPlayer?.playerId === playerId ? 'grabbing' : 'grab'
                  }}
                >
                  {player.avatarUrl ? (
                    <img 
                      className="player-chip-avatar" 
                      src={player.avatarUrl} 
                      alt={player.name}
                      onMouseDown={(e) => handleMouseDown(e, board.id, playerId)}
                      title="Kéo để di chuyển"
                      style={{ cursor: 'grab' }}
                    />
                  ) : (
                    <div 
                      className="player-chip-avatar placeholder"
                      onMouseDown={(e) => handleMouseDown(e, board.id, playerId)}
                      title="Kéo để di chuyển"
                      style={{ cursor: 'grab' }}
                    >
                      👤
                    </div>
                  )}
                  <div className="player-chip-text">
                    <div className="player-chip-name">{player.name}</div>
                    <div className="player-chip-meta">
                      <span className="tier-badge-mini">Tier {player.tier}</span>
                    </div>
                  </div>
                  {!hideControls && (
                    <button 
                      className="remove-player" 
                      onClick={() => removePlayerFromBoard(board.id, playerId)}
                      title="Xóa khỏi sân"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  if (loading) return <div style={{ padding: 16 }}>Đang tải danh sách cầu thủ...</div>;

  // Modal list (show all players - allow duplicates across boards)
  const renderPicker = () => {
    if (!pickerOpen) return null;
    const list = players.filter((p) => (
      !searchQuery || String(p.name).toLowerCase().includes(searchQuery.toLowerCase())
    ));
    return (
      <div className="modal-overlay" onClick={closePicker}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
          <h2>Chọn cầu thủ</h2>
          <input
            className="pitch-input"
            placeholder="Tìm tên..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div className="picker-list">
            {list.map((p) => (
              <button key={p.id} className="picker-item" onClick={() => assignPlayerToBoard(p.id)}>
                {p.avatarUrl ? (
                  <img className="picker-avatar" src={p.avatarUrl} alt={p.name} />
                ) : (
                  <div className="picker-avatar placeholder">👤</div>
                )}
                <div className="picker-text">
                  <div className="picker-name">{p.name}</div>
                  <div className="picker-sub">
                    <span className="tier-badge-mini">Tier {p.tier}</span>
                    <span className={roleBadgeClass(p.role)} style={{ marginLeft: 6 }}>{p.role}</span>
                  </div>
                </div>
              </button>
            ))}
            {list.length === 0 && <div style={{ opacity: .85 }}>Không có cầu thủ phù hợp</div>}
          </div>
          <div className="modal-actions">
            <button onClick={closePicker}>Đóng</button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="formation-wrap">
    <div className="formation-toolbar">
      <button 
        onClick={addBoard}
        style={{ 
          backgroundColor: '#4CAF50',
          color: 'white'
        }}
      >
        Thêm sơ đồ
      </button>
      <button 
        onClick={syncFromTeams}
        style={{ 
          backgroundColor: '#FF9800',
          color: 'white',
          marginLeft: '10px'
        }}
      >
        Đồng bộ từ chia đội
      </button>
    </div>

      <div className="formation-layout single">
        <div className="formation-boards">
          {boards.map((b) => (
            <FormationPitch key={b.id} board={b} />
          ))}
        </div>
      </div>

      {renderPicker()}
    </div>
  );
}


