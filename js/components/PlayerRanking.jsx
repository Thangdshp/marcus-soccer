import React, { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, message, Card } from 'antd';
import { EditOutlined, TrophyOutlined, TrophyFilled } from '@ant-design/icons';
import styled from 'styled-components';
import { db, ref, get, update } from "../firebase";
import { FaMedal } from 'react-icons/fa';
import { GiLaurelCrown } from 'react-icons/gi';

const PageTitle = styled.h1`
  text-align: center;
  font-size: 2.5em;
  margin: 40px 0 50px;
  color: #ffffff;
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 1px;
  position: relative;
  padding-bottom: 15px;
  text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.2);

  &:after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 60px;
    height: 4px;
    background: linear-gradient(90deg, #ffd700, #ffed4a);
    border-radius: 2px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  }

  @media (max-width: 768px) {
    font-size: 2em;
    margin: 20px 0 30px;
  }

  @media (max-width: 480px) {
    font-size: 1.8em;
    margin: 15px 0 25px;
  }
`;

const RankingContainer = styled.div`
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;

  @media (max-width: 768px) {
    padding: 10px;
  }
`;

const TopPlayersContainer = styled.div`
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 30px;
  margin-bottom: 40px;
  padding: 20px 0;
  position: relative;

  @media (max-width: 1024px) {
    gap: 20px;
  }

  @media (max-width: 768px) {
    flex-direction: column;
    align-items: center;
    gap: 15px;
  }
`;

const PlayerCard = styled(Card)`
  width: 280px;
  text-align: center;
  border-radius: 15px;
  position: relative;
  transition: all 0.3s ease;
  
  @media (max-width: 1024px) {
    width: 250px;
  }

  @media (max-width: 768px) {
    width: 100%;
    max-width: 320px;
    order: unset !important;
    margin-bottom: 15px !important;
    transform: none !important;
  }
  
  &.gold {
    background: linear-gradient(135deg, #ffd700, #ffed4a);
    transform: scale(1.1);
    box-shadow: 0 8px 16px rgba(255, 215, 0, 0.3);
    order: 0;
    margin-bottom: 20px;

    @media (max-width: 768px) {
      order: -1 !important;
    }
  }
  
  &.silver {
    background: linear-gradient(135deg, #C0C0C0, #E8E8E8);
    box-shadow: 0 8px 16px rgba(192, 192, 192, 0.3);
    order: -1;
  }
  
  &.bronze {
    background: linear-gradient(135deg, #CD7F32, #DFA878);
    box-shadow: 0 8px 16px rgba(205, 127, 50, 0.3);
    order: 1;
  }

  .ant-card-body {
    padding: 24px;
  }

  &:hover {
    transform: translateY(-5px);
  }

  &:hover .edit-button {
    opacity: 1;
  }
`;

const PlayerName = styled.h2`
  margin: 10px 0;
  color: #333;
  font-size: 1.5em;
`;

const PlayerStats = styled.div`
  margin: 15px 0;
  font-size: 1.1em;
  color: #444;
  display: flex;
  justify-content: space-between;
  padding: 5px 0;
  border-bottom: 1px dashed rgba(0,0,0,0.1);

  &:last-child {
    border-bottom: none;
  }

  .gold & {
    color: #001838;
  }

  .silver & {
    color: #001838;
  }

  .bronze & {
    color: #001838;
  }
`;

const StatLabel = styled.span`
  font-weight: bold;
  color: #001838;
`;

const TopStatValue = styled.span`
  color: #001838;
  font-weight: bold;
  font-size: 1.2em;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.1);
`;

const EditButton = styled(Button)`
  position: absolute;
  top: 10px;
  right: 10px;
  opacity: 0;
  transition: opacity 0.3s ease;
`;

const TopIcon = styled.div`
  font-size: 48px;
  margin-bottom: 20px;
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;

  &.gold {
    color: #B8860B;
    text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.2);
    animation: shine 2s infinite;
    
    svg {
      filter: drop-shadow(0 0 8px rgba(255, 215, 0, 0.8));
    }
  }
  &.silver {
    color: #707070;
    text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.2);
    
    svg {
      filter: drop-shadow(0 0 8px rgba(192, 192, 192, 0.8));
    }
  }
  &.bronze {
    color: #8B4513;
    text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.2);
    
    svg {
      filter: drop-shadow(0 0 8px rgba(205, 127, 50, 0.8));
    }
  }

  @keyframes shine {
    0% {
      filter: brightness(100%) contrast(100%);
      transform: scale(1);
    }
    50% {
      filter: brightness(130%) contrast(120%);
      transform: scale(1.1);
    }
    100% {
      filter: brightness(100%) contrast(100%);
      transform: scale(1);
    }
  }
`;

const RankNumber = styled.div`
  position: absolute;
  top: -10px;
  right: -10px;
  background: ${props => props.color};
  color: white;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: 14px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.2);
`;

const TableContainer = styled.div`
  background: linear-gradient(135deg, #001838, #0a2b5c);
  padding: 24px;
  border-radius: 15px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
  overflow-x: auto;

  @media (max-width: 768px) {
    padding: 15px;
    border-radius: 10px;
  }

  .ant-table {
    background: transparent;
    
    .ant-table-thead > tr > th {
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
      font-weight: bold;
      border-bottom: 2px solid #1890ff;
      text-transform: uppercase;
      font-size: 1.1em;
      padding: 16px;
    }

    .ant-table-tbody > tr > td {
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      color: #fff;
      transition: all 0.3s ease;
    }

    .ant-table-tbody > tr:hover > td {
      background: rgba(255, 255, 255, 0.05) !important;
    }

    .row-odd {
      background: rgba(255, 255, 255, 0.02);
    }

    .row-even {
      background: transparent;
    }

    @media (max-width: 768px) {
      .ant-table-thead > tr > th {
        padding: 12px 8px;
        font-size: 0.9em;
      }

      .ant-table-tbody > tr > td {
        padding: 8px;
        font-size: 0.9em;
      }
    }
  }
`;

const RankCell = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: bold;
  color: #fff;
`;

const StyledButton = styled(Button)`
  background: linear-gradient(135deg, #1890ff, #096dd9);
  border: none;
  box-shadow: 0 2px 4px rgba(24, 144, 255, 0.2);
  
  &:hover {
    background: linear-gradient(135deg, #096dd9, #0050b3);
    transform: translateY(-1px);
  }

  &:active {
    transform: translateY(0);
  }

  @media (max-width: 768px) {
    padding: 4px 8px;
    font-size: 0.9em;

    .anticon {
      font-size: 0.9em;
    }
  }
`;

const StatValue = styled.span`
  color: ${props => props.highlight ? '#1890ff' : '#fff'};
  font-weight: ${props => props.highlight ? 'bold' : 'normal'};
  text-shadow: ${props => props.highlight ? '0 0 10px rgba(24, 144, 255, 0.5)' : 'none'};
`;

const StyledModal = styled(Modal)`
  @media (max-width: 768px) {
    .ant-modal-content {
      padding: 16px;
    }
    
    .ant-modal-header {
      padding: 16px;
    }
    
    .ant-modal-body {
      padding: 16px;
      max-height: calc(100vh - 200px);
      overflow-y: auto;
    }
  }
`;

const PlayerRanking = () => {
  const [players, setPlayers] = useState([]);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [form] = Form.useForm();
  const currentUser = React.useMemo(() => {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); } catch { return null; }
  }, []);

  useEffect(() => {
    fetchPlayers();
  }, []);

  const fetchPlayers = async () => {
    try {
      const playersRef = ref(db, 'players');
      const snapshot = await get(playersRef);
      
      if (snapshot.exists()) {
        const playersData = Object.entries(snapshot.val()).map(([id, data]) => ({
          id,
          name: data.name,
          tier: data.tier,
          goals: data.goals || 0,
          assists: data.assists || 0,
        }));
        console.log("All players:", playersData);
        setPlayers(playersData);
      } else {
        console.log("No data available");
        setPlayers([]);
      }
    } catch (error) {
      console.error("Error fetching players:", error);
      message.error('Không thể tải dữ liệu cầu thủ');
    }
  };

  const calculatePoints = (goals, assists) => {
    return goals + (assists * 0.5);
  };

  const handleEdit = (player) => {
    if (!(currentUser && currentUser.isAdmin)) return;
    setSelectedPlayer(player);
    form.setFieldsValue({
      goals: player.goals || 0,
      assists: player.assists || 0,
    });
    setIsModalVisible(true);
  };

  const handleSave = async (values) => {
    try {
      const playerRef = ref(db, `players/${selectedPlayer.id}`);
      await update(playerRef, {
        goals: Number(values.goals),
        assists: Number(values.assists),
      });
      
      await fetchPlayers(); // Tải lại dữ liệu sau khi cập nhật
      message.success('Cập nhật thành công!');
      setIsModalVisible(false);
    } catch (error) {
      console.error("Error updating player:", error);
      message.error('Có lỗi xảy ra khi cập nhật!');
    }
  };

  const sortedPlayers = [...players].sort((a, b) => 
    calculatePoints(b.goals, b.assists) - calculatePoints(a.goals, a.assists)
  );

  const columns = [
    {
      title: 'Xếp hạng',
      key: 'ranking',
      render: (_, __, index) => (
        <RankCell>
          <span>{index + 4}</span>
        </RankCell>
      ),
      width: 100,
    },
    {
      title: 'Tên cầu thủ',
      dataIndex: 'name',
      key: 'name',
      render: (name) => (
        <span style={{ 
          color: '#fff',
          fontWeight: 'bold',
          fontSize: '1.1em'
        }}>
          {name}
        </span>
      )
    },
    {
      title: 'Bàn thắng',
      dataIndex: 'goals',
      key: 'goals',
      render: (goals) => (
        <StatValue highlight={goals > 0}>
          {goals || 0}
        </StatValue>
      ),
    },
    {
      title: 'Kiến tạo',
      dataIndex: 'assists',
      key: 'assists',
      render: (assists) => (
        <StatValue highlight={assists > 0}>
          {assists || 0}
        </StatValue>
      ),
    },
    {
      title: 'Điểm',
      key: 'points',
      render: (record) => (
        <StatValue highlight={true}>
          {calculatePoints(record.goals || 0, record.assists || 0).toFixed(1)}
        </StatValue>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      render: (record) => (
        (currentUser && currentUser.isAdmin) ? (
          <StyledButton 
            icon={<EditOutlined />} 
            onClick={() => handleEdit(record)}
          >
            Chỉnh sửa
          </StyledButton>
        ) : null
      ),
    },
  ];

  return (
    <RankingContainer>
      <PageTitle>Bảng xếp hạng cầu thủ</PageTitle>
      
      <TopPlayersContainer>
        {sortedPlayers.slice(0, 3).map((player, index) => {
          const position = index === 0 ? 'gold' : index === 1 ? 'silver' : 'bronze';
          const scale = index === 0 ? 1.2 : 1;
          const marginTop = index === 0 ? '-30px' : '0';

          const getTopIcon = () => {
            switch(index) {
              case 0:
                return (
                  <TopIcon className="gold">
                    <GiLaurelCrown style={{ 
                      filter: 'drop-shadow(0 0 10px rgba(255, 215, 0, 0.8))',
                      WebkitTextStroke: '1px #B8860B',
                    }} />
                    <RankNumber color="#B8860B">1</RankNumber>
                  </TopIcon>
                );
              case 1:
                return (
                  <TopIcon className="silver">
                    <TrophyFilled style={{ 
                      filter: 'drop-shadow(0 0 8px rgba(192, 192, 192, 0.8))',
                      WebkitTextStroke: '1px #707070',
                    }} />
                    <RankNumber color="#707070">2</RankNumber>
                  </TopIcon>
                );
              case 2:
                return (
                  <TopIcon className="bronze">
                    <FaMedal style={{ 
                      filter: 'drop-shadow(0 0 8px rgba(205, 127, 50, 0.8))',
                      WebkitTextStroke: '1px #8B4513',
                    }} />
                    <RankNumber color="#8B4513">3</RankNumber>
                  </TopIcon>
                );
              default:
                return null;
            }
          };

          return (
            <PlayerCard 
              key={player.id} 
              className={position}
              style={{ 
                transform: `scale(${scale})`,
                marginTop
              }}
            >
              {getTopIcon()}
              <PlayerName>{player.name}</PlayerName>
              
              <PlayerStats>
                <StatLabel>Bàn thắng:</StatLabel>
                <TopStatValue>{player.goals || 0}</TopStatValue>
              </PlayerStats>
              
              <PlayerStats>
                <StatLabel>Kiến tạo:</StatLabel>
                <TopStatValue>{player.assists || 0}</TopStatValue>
              </PlayerStats>
              
              <PlayerStats>
                <StatLabel>Tổng điểm:</StatLabel>
                <TopStatValue>
                  {calculatePoints(player.goals || 0, player.assists || 0).toFixed(1)}
                </TopStatValue>
              </PlayerStats>

              <EditButton
                type="primary"
                icon={<EditOutlined />}
                className="edit-button"
                onClick={() => handleEdit(player)}
              />
            </PlayerCard>
          );
        })}
      </TopPlayersContainer>

      <TableContainer>
        <Table 
          columns={columns} 
          dataSource={sortedPlayers.slice(3)} 
          rowKey="id"
          pagination={false}
          bordered={false}
          rowClassName={(record, index) => `row-${index % 2 ? 'even' : 'odd'}`}
          scroll={{ x: 'max-content' }}
        />
      </TableContainer>

      {currentUser && currentUser.isAdmin && (
      <StyledModal
        title={`Chỉnh sửa thông tin - ${selectedPlayer?.name}`}
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        footer={null}
        width={window.innerWidth > 768 ? 520 : '95%'}
      >
        <Form
          form={form}
          onFinish={handleSave}
          layout="vertical"
        >
          <Form.Item
            name="goals"
            label="Số bàn thắng"
            rules={[{ required: true, message: 'Vui lòng nhập số bàn thắng!' }]}
          >
            <Input type="number" min={0} />
          </Form.Item>
          <Form.Item
            name="assists"
            label="Số kiến tạo"
            rules={[{ required: true, message: 'Vui lòng nhập số kiến tạo!' }]}
          >
            <Input type="number" min={0} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block>
              Lưu thay đổi
            </Button>
          </Form.Item>
        </Form>
      </StyledModal>
      )}
    </RankingContainer>
  );
};

export default PlayerRanking; 