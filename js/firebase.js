// Import các thư viện từ Firebase
import { initializeApp } from "firebase/app";
import { 
  getDatabase, 
  ref, 
  set, 
  onValue, 
  push, 
  update, 
  remove,
  get 
} from "firebase/database";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { samplePlayers } from './data/players';

// Cấu hình Firebase
const firebaseConfig = {
    apiKey: "AIzaSyAY-38J-cRXfnViWRIUZd4ntkN136kCUmg",
    authDomain: "avada-football.firebaseapp.com",
    databaseURL: "https://avada-football-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "avada-football",
    storageBucket: "avada-football.appspot.com",
    messagingSenderId: "786605141448",
    appId: "1:786605141448:web:4d94d8decb747d6a44e4fd"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);

// Lấy instance của Realtime Database
const db = getDatabase(app);
// Storage for player images
const storage = getStorage(app);

// Hàm helper để khởi tạo/reset dữ liệu
export const initializeDatabase = async () => {
  try {
    const playersRef = ref(db, 'players');
    
    // Reset database
    await set(playersRef, null);
    
    // Tạo dữ liệu mới với key là id của cầu thủ
    const playersObject = {};
    samplePlayers.forEach(player => {
      playersObject[player.id] = {
        ...player,
        id: player.id.toString(), // Đảm bảo id là string
        // Thêm role mặc định nếu chưa có
        role: player.role || 'ATT',
        username: player.username || player.name || `player_${player.id}`,
        password: player.password || '1',
        isAdmin: player.isAdmin || false
      };
    });
    
    await set(playersRef, playersObject);
    return true;
  } catch (error) {
    console.error('Error initializing database:', error);
    return false;
  }
};

// Export tất cả các hàm cần thiết
export { 
  db, 
  ref, 
  set, 
  onValue, 
  push, 
  update, 
  remove,
  get,
  storage,
  storageRef,
  uploadBytes,
  getDownloadURL
};
