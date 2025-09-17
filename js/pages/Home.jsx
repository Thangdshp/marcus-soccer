import React, { useState } from "react";
import Attendance from "../components/Attendance";
import Teams from "../components/Teams";
import PlayerList from "../components/PlayerList";
import PlayerStats from "../components/PlayerStats";
import PlayerRanking from "../components/PlayerRanking";
import FormationBuilder from "./FormationBuilder";
import CaptainDraft from "../components/CaptainDraft";
import styled from 'styled-components';

const Home = () => {
  const [page, setPage] = useState("attendance");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  // Session guard
  React.useEffect(() => {
    const cu = localStorage.getItem('currentUser');
    if (!cu) {
      window.location.href = '/login';
    }
  }, []);

  const handlePageChange = (newPage) => {
    setPage(newPage);
    setMobileMenuOpen(false); // Close menu after selection
  };

  return (
    <div className="container">
      <header className="top-navbar">
        <div className="brand">AVADA SOCCER</div>
        
        {/* Desktop Navigation */}
        <nav className="nav-items desktop-nav">
          <button onClick={() => handlePageChange("attendance")}>Điểm danh</button>
          <button onClick={() => handlePageChange("teams")}>Chia đội</button>
          <button onClick={() => handlePageChange("captain-draft")}>Pick tướng</button>
          <button onClick={() => handlePageChange("players")}>Danh sách cầu thủ</button>
          <button onClick={() => handlePageChange("formation")}>
            Sơ đồ chiến thuật
          </button>
          <button onClick={() => handlePageChange("ranking")}>Bảng xếp hạng</button>
          <button className="logout-btn" onClick={() => { localStorage.removeItem('currentUser'); window.location.href='/login'; }}>Đăng xuất</button>
        </nav>

        {/* Mobile Hamburger Button */}
        <button 
          className="mobile-menu-toggle"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          <span className={`hamburger-line ${mobileMenuOpen ? 'active' : ''}`}></span>
          <span className={`hamburger-line ${mobileMenuOpen ? 'active' : ''}`}></span>
          <span className={`hamburger-line ${mobileMenuOpen ? 'active' : ''}`}></span>
        </button>

        {/* Mobile Dropdown Menu */}
        <nav className={`mobile-nav ${mobileMenuOpen ? 'open' : ''}`}>
          <div className="mobile-nav-content">
            <button onClick={() => handlePageChange("attendance")}>
              <span className="nav-icon">📋</span>
              Điểm danh
            </button>
            <button onClick={() => handlePageChange("teams")}>
              <span className="nav-icon">⚽</span>
              Chia đội
            </button>
            <button onClick={() => handlePageChange("captain-draft")}>
              <span className="nav-icon">🏆</span>
              Pick tướng
            </button>
            <button onClick={() => handlePageChange("players")}>
              <span className="nav-icon">👥</span>
              Danh sách cầu thủ
            </button>
            <button onClick={() => handlePageChange("formation")}>
              <span className="nav-icon">🏟️</span>
              Sơ đồ chiến thuật
            </button>
            <button onClick={() => handlePageChange("ranking")}>
              <span className="nav-icon">🥇</span>
              Bảng xếp hạng
            </button>
            <button className="mobile-logout-btn" onClick={() => { localStorage.removeItem('currentUser'); window.location.href='/login'; }}>
              <span className="nav-icon">🚪</span>
              Đăng xuất
            </button>
          </div>
        </nav>
      </header>

      {page === "attendance" && <Attendance />}
      {page === "teams" && <Teams />}
      {page === "captain-draft" && <CaptainDraft />}
      {page === "players" && <PlayerList />}
      {page === "formation" && <FormationBuilder />}
      {page === "ranking" && <PlayerRanking />}
    </div>
  );
};

export default Home; 