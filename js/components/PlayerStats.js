import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Grid, 
  Card, 
  CardContent, 
  Typography, 
  Avatar,
  Tabs,
  Tab,
  InputBase,
  IconButton,
  Paper,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Slider,
} from '@mui/material';
import { styled } from '@mui/material/styles';
import SearchIcon from '@mui/icons-material/Search';
import StarIcon from '@mui/icons-material/Star';
import EditIcon from '@mui/icons-material/Edit';
import { Radar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
} from 'chart.js';
import { 
  db, 
  ref, 
  set, 
  onValue, 
  get,
  initializeDatabase 
} from '../firebase';
import { samplePlayers, getTierColor } from '../data/players';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';

// Đăng ký các components cho Chart.js
ChartJS.register(
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
);

const calculateOverall = (stats) => {
  if (!stats) return 0;
  const values = Object.values(stats);
  const sum = values.reduce((acc, val) => acc + val, 0);
  return Math.round(sum / values.length);
};

const StatsBar = styled(Box)(({ theme }) => ({
  height: 8,
  borderRadius: 4,
  backgroundColor: 'rgba(255,255,255,0.1)',
  position: 'relative',
  overflow: 'hidden',
}));

const StatsFill = styled(Box)(({ value, color }) => ({
  height: '100%',
  width: `${value}%`,
  backgroundColor: color || '#4CAF50',
  borderRadius: 4,
  transition: 'width 0.5s ease',
}));

const SearchBar = styled(Paper)(({ theme }) => ({
  padding: '2px 4px',
  display: 'flex',
  alignItems: 'center',
  width: 400,
  backgroundColor: 'rgba(255,255,255,0.1)',
  marginBottom: theme.spacing(3),
}));

const TierChip = styled(Chip)({
  color: 'white',
  fontWeight: 'bold',
  marginRight: 8,
});

const PlayerCard = ({ player, onStatsUpdate, canEdit }) => {
  const [open, setOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [editedStats, setEditedStats] = useState(player.stats || {
    SHO: 0,
    DRI: 0,
    PAS: 0,
    SPD: 0,
    STR: 0,
    DEF: 0
  });

  const handleOpen = () => { if (canEdit) setOpen(true); };
  const handleClose = () => setOpen(false);

  const handleStatChange = (stat) => (event, value) => {
    setEditedStats(prev => ({
      ...prev,
      [stat]: value
    }));
  };

  const handleSave = () => {
    if (!canEdit) return;
    onStatsUpdate(player.firebaseKey, editedStats);
    handleClose();
  };

  const getStatColor = (value) => {
    if (value >= 90) return '#FFD700';
    if (value >= 80) return '#4CAF50';
    if (value >= 70) return '#2196F3';
    return '#FF9800';
  };

  // Cấu hình cho biểu đồ radar
  const radarData = {
    labels: ['SHO', 'DRI', 'PAS', 'SPD', 'STR', 'DEF'],
    datasets: [
      {
        data: player.stats ? [
          player.stats.SHO,
          player.stats.DRI,
          player.stats.PAS,
          player.stats.SPD,
          player.stats.STR,
          player.stats.DEF
        ] : [0, 0, 0, 0, 0, 0],
        fill: true,
        backgroundColor: `${getTierColor(player.team)}33`,
        borderColor: getTierColor(player.team),
        borderWidth: 2,
        pointBackgroundColor: getTierColor(player.team),
        pointBorderColor: '#fff',
        pointHoverBackgroundColor: '#fff',
        pointHoverBorderColor: getTierColor(player.team)
      }
    ]
  };

  const radarOptions = {
    scales: {
      r: {
        min: 0,
        max: 100,
        beginAtZero: true,
        ticks: {
          display: false,
        },
        grid: {
          color: 'rgba(255, 255, 255, 0.1)',
          circular: true
        },
        angleLines: {
          color: 'rgba(255, 255, 255, 0.1)',
        },
        pointLabels: {
          color: 'white',
          font: {
            size: 12,
            weight: 'bold'
          }
        }
      }
    },
    plugins: {
      legend: {
        display: false
      }
    },
    maintainAspectRatio: false,
    elements: {
      line: {
        borderWidth: 2
      },
      point: {
        radius: 3,
        hoverRadius: 5,
        borderWidth: 2
      }
    }
  };

  // Thêm hàm toggle collapse
  const toggleCollapse = () => {
    setIsCollapsed(!isCollapsed);
  };

  return (
    <Card 
      sx={{ 
        height: 'auto',
        backgroundColor: 'rgba(255,255,255,0.05)', 
        color: 'white',
        transition: 'all 0.3s ease',
        '&:hover': {
          transform: isCollapsed ? 'none' : 'translateY(-5px)',
          boxShadow: isCollapsed ? 'none' : `0 8px 16px ${getTierColor(player.team)}40`,
        }
      }}
    >
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        {/* Header - Luôn hiển thị */}
        <Box 
          sx={{
            display: 'flex', 
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2
          }}
        >
          {/* Thông tin cầu thủ */}
          <Box sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: 2,
            minWidth: 0, // Quan trọng cho text overflow
          }}>
            <Avatar
              src={player.image}
              sx={{ 
                width: { xs: 45, sm: 50 }, 
                height: { xs: 45, sm: 50 },
                flexShrink: 0, // Không cho avatar co lại
                border: `2px solid ${getTierColor(player.team)}`,
              }}
            />
            <Box sx={{ minWidth: 0 }}> {/* Container cho text overflow */}
              <Typography 
                variant="h6" 
                fontWeight="bold"
                sx={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontSize: { xs: '1rem', sm: '1.25rem' }
                }}
              >
                {player.name}
              </Typography>
              <Box display="flex" alignItems="center" gap={1}>
                <TierChip 
                  label={player.team}
                  sx={{ 
                    backgroundColor: getTierColor(player.team),
                    height: 24,
                    fontSize: { xs: '0.75rem', sm: '0.875rem' }
                  }}
                  size="small"
                />
                {player.team === 'Tier S' && (
                  <StarIcon sx={{ color: '#FFD700', fontSize: 16 }} />
                )}
              </Box>
            </Box>
          </Box>

          {/* Overall và Controls */}
          <Box sx={{ 
            display: 'flex', 
            alignItems: 'center',
            gap: 1,
            flexShrink: 0 // Không cho phần này co lại
          }}>
            <Typography
              variant="h4"
              sx={{
                bgcolor: getTierColor(player.team),
                color: 'white',
                p: { xs: '4px 8px', sm: '6px 12px' },
                borderRadius: '8px',
                fontWeight: 'bold',
                fontSize: { xs: '1.25rem', sm: '1.5rem' },
                lineHeight: 1
              }}
            >
              {calculateOverall(player.stats)}
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              {canEdit && (
                <IconButton 
                  size="small"
                  onClick={handleOpen}
                  sx={{ 
                    color: 'white',
                    '&:hover': { color: getTierColor(player.team) }
                  }}
                >
                  <EditIcon sx={{ fontSize: { xs: 18, sm: 20 } }} />
                </IconButton>
              )}
              <IconButton
                size="small"
                onClick={toggleCollapse}
                sx={{
                  color: 'white',
                  '&:hover': { color: getTierColor(player.team) }
                }}
              >
                {isCollapsed ? (
                  <VisibilityIcon sx={{ fontSize: { xs: 18, sm: 20 } }} />
                ) : (
                  <VisibilityOffIcon sx={{ fontSize: { xs: 18, sm: 20 } }} />
                )}
              </IconButton>
            </Box>
          </Box>
        </Box>

        {/* Stats Grid khi thu gọn */}
        {isCollapsed && (
          <Box 
            sx={{ 
              display: 'grid',
              gridTemplateColumns: 'repeat(6, 1fr)',
              gap: { xs: 0.5, sm: 1 },
              mt: 2,
              px: { xs: 0.5, sm: 1 }
            }}
          >
            {Object.entries(player.stats || {}).map(([stat, value]) => (
              <Box
                key={stat}
                sx={{
                  p: { xs: 0.5, sm: 1 },
                  bgcolor: 'rgba(255,255,255,0.03)',
                  borderRadius: 1,
                  textAlign: 'center'
                }}
              >
                <Typography 
                  sx={{ 
                    color: getStatColor(value),
                    fontWeight: 'bold',
                    fontSize: { xs: '0.875rem', sm: '1rem' },
                    lineHeight: 1
                  }}
                >
                  {value}
                </Typography>
                <Typography 
                  sx={{ 
                    color: 'rgba(255,255,255,0.7)',
                    fontSize: { xs: '0.75rem', sm: '0.875rem' },
                    mt: 0.5
                  }}
                >
                  {stat}
                </Typography>
              </Box>
            ))}
          </Box>
        )}

        {/* Stats Section khi mở rộng */}
        <Box 
          sx={{ 
            height: isCollapsed ? 0 : 'auto',
            opacity: isCollapsed ? 0 : 1,
            transition: 'all 0.3s ease',
            overflow: 'hidden',
            mt: isCollapsed ? 0 : 3
          }}
        >
          {/* Radar Chart */}
          <Box 
            sx={{ 
              width: '100%',
              height: { xs: 250, sm: 300 },
              display: 'flex',
              justifyContent: 'center',
              position: 'relative',
              mb: 3
            }}
          >
            <Radar data={radarData} options={radarOptions} />
          </Box>

          {/* Stats Grid */}
          <Box 
            sx={{ 
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' },
              gap: { xs: 1, sm: 2 }
            }}
          >
            {Object.entries(player.stats || {}).map(([stat, value], index) => (
              <Box 
                key={`${player.firebaseKey}-${stat}-${index}`}
                sx={{
                  p: { xs: 1, sm: 1.5 },
                  backgroundColor: 'rgba(255,255,255,0.03)',
                  borderRadius: 1,
                  textAlign: 'center'
                }}
              >
                <Typography 
                  variant="h5" 
                  sx={{ 
                    fontWeight: 'bold',
                    color: getStatColor(value),
                    fontSize: { xs: '1.2rem', sm: '1.5rem' }
                  }}
                >
                  {value}
                </Typography>
                <Typography 
                  variant="body2" 
                  sx={{ 
                    color: 'rgba(255,255,255,0.7)',
                    fontWeight: 500,
                    mt: 0.5
                  }}
                >
                  {stat}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        {/* Dialog giữ nguyên */}
        <Dialog open={open && canEdit} onClose={handleClose} maxWidth="sm" fullWidth>
          <DialogTitle sx={{ bgcolor: 'grey.900', color: 'white' }}>
            Chỉnh sửa chỉ số - {player.name}
          </DialogTitle>
          <DialogContent sx={{ bgcolor: 'grey.900', pt: 2 }}>
            {Object.entries(editedStats).map(([stat, value], index) => (
              <Box key={`${player.firebaseKey}-${stat}-${index}`} sx={{ mb: 3 }}>
                <Typography color="white" gutterBottom>
                  {stat}: {value}
                </Typography>
                <Slider
                  value={value}
                  onChange={handleStatChange(stat)}
                  min={0}
                  max={100}
                  valueLabelDisplay="auto"
                  sx={{
                    color: getTierColor(player.team)
                  }}
                />
              </Box>
            ))}
          </DialogContent>
          <DialogActions sx={{ bgcolor: 'grey.900', p: 2 }}>
            <Button onClick={handleClose} color="inherit">
              Hủy
            </Button>
            <Button 
              onClick={handleSave}
              variant="contained"
              sx={{ bgcolor: getTierColor(player.team) }}
            >
              Lưu
            </Button>
          </DialogActions>
        </Dialog>
      </CardContent>
    </Card>
  );
};

function PlayerStats() {
  const playersRef = ref(db, 'players');
  
  const [selectedTier, setSelectedTier] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const currentUser = React.useMemo(() => {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); } catch { return null; }
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        const snapshot = await get(playersRef);
        if (!snapshot.exists()) {
          await initializeDatabase();
        }
        
        // Lắng nghe thay đổi realtime
        const unsubscribe = onValue(playersRef, (snapshot) => {
          const data = snapshot.val();
          if (data) {
            // Chuyển đổi data thành array và thêm key vào mỗi player
            const playersArray = Object.entries(data).map(([key, player]) => ({
              ...player,
              firebaseKey: key
            }));
            setPlayers(playersArray);
          }
          setLoading(false);
        });

        return () => unsubscribe();
      } catch (error) {
        console.error('Error loading data:', error);
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const handleTierChange = (event, newValue) => {
    setSelectedTier(newValue);
  };

  const handleSearch = (event) => {
    setSearchQuery(event.target.value);
  };

  const getTierFromOverall = (overall) => {
    if (overall >= 90) return "S";    // Tier S: 90-100 (siêu sao)
    if (overall >= 80) return "A";    // Tier A: 80-89 (xuất sắc)
    if (overall >= 70) return "1";    // Tier 1: 70-79 (giỏi)
    if (overall >= 60) return "2";    // Tier 2: 60-69 (khá)
    if (overall >= 50) return "3";    // Tier 3: 50-59 (trung bình)
    return "4";                       // Tier 4: <50 (cần cải thiện)
  };

  const handleStatsUpdate = async (playerId, newStats) => {
    try {
      const player = players.find(p => p.firebaseKey === playerId);
      if (player) {
        // Tính overall mới
        const newOverall = calculateOverall(newStats);
        // Xác định tier mới
        const newTier = getTierFromOverall(newOverall);
        
        console.log('Debug:', {
          newStats,
          newOverall,
          newTier,
          playerId
        });

        // Cập nhật toàn bộ thông tin player
        const playerRef = ref(db, `players/${player.firebaseKey}`);
        const updatedPlayer = {
          ...player,
          stats: newStats,
          overall: newOverall,
          tier: newTier,
          team: `Tier ${newTier}`
        };
        
        await set(playerRef, updatedPlayer);
      }
    } catch (error) {
      console.error('Error updating stats:', error);
      alert('Có lỗi xảy ra khi cập nhật chỉ số!');
    }
  };

  const handleReset = async () => {
    try {
      const success = await initializeDatabase();
      if (success) {
        alert('Đã khôi phục dữ liệu mặc định!');
      }
    } catch (error) {
      console.error('Error resetting data:', error);
      alert('Có lỗi xảy ra khi khôi phục dữ liệu!');
    }
  };

  // Đảm bảo players là array trước khi filter
  const filteredPlayers = Array.isArray(players) ? players
    .filter(player => 
      selectedTier === 'all' || player?.team?.toLowerCase() === selectedTier.toLowerCase()
    )
    .filter(player =>
      player?.name?.toLowerCase().includes(searchQuery.toLowerCase())
    ) : [];

  return (
    <Box sx={{ p: 4, backgroundColor: '#121212', minHeight: '100vh' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Typography 
          variant="h3" 
          color="white" 
          fontWeight="bold"
          sx={{ textShadow: '0 2px 4px rgba(0,0,0,0.3)' }}
        >
          Chỉ số cầu thủ
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'center', mb: 4 }}>
        <SearchBar>
          <InputBase
            sx={{ ml: 1, flex: 1, color: 'white' }}
            placeholder="Tìm kiếm cầu thủ..."
            value={searchQuery}
            onChange={handleSearch}
          />
          <IconButton sx={{ p: '10px', color: 'white' }}>
            <SearchIcon />
          </IconButton>
        </SearchBar>
      </Box>

      <Tabs 
        value={selectedTier}
        onChange={handleTierChange}
        centered
        sx={{ 
          mb: 4,
          '& .MuiTab-root': { color: 'rgba(255,255,255,0.7)' },
          '& .Mui-selected': { color: 'white' }
        }}
      >
        <Tab key="all" value="all" label="Tất cả" />
        <Tab key="tier-s" value="Tier S" label="Tier S" />
        <Tab key="tier-a" value="Tier A" label="Tier A" />
        <Tab key="tier-1" value="Tier 1" label="Tier 1" />
        <Tab key="tier-2" value="Tier 2" label="Tier 2" />
        <Tab key="tier-3" value="Tier 3" label="Tier 3" />
        <Tab key="tier-4" value="Tier 4" label="Tier 4" />
      </Tabs>

      <Grid container spacing={3}>
        {filteredPlayers.map((player) => (
          <Grid item xs={12} sm={6} lg={4} key={player.firebaseKey}>
            <PlayerCard 
              player={{...player, id: player.firebaseKey}}
              onStatsUpdate={handleStatsUpdate}
              canEdit={!!(currentUser && currentUser.isAdmin)}
            />
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

export default PlayerStats; 