CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(80) NOT NULL,
  staff_id VARCHAR(20) NOT NULL UNIQUE,
  password VARCHAR(100) NOT NULL,
  role ENUM('employee','admin') NOT NULL DEFAULT 'employee'
);

CREATE TABLE attendances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type ENUM('IN','OUT') NOT NULL,
  status ENUM('On-site','Remote') NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  distance INT NOT NULL,
  remark VARCHAR(200),
  ip_address VARCHAR(45),
  is_late BOOLEAN NOT NULL DEFAULT 0,
  is_suspicious BOOLEAN NOT NULL DEFAULT 0,
  punch_time DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX attendances_user_time ON attendances (user_id, punch_time);

CREATE TABLE leave_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(20) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason VARCHAR(500) NOT NULL,
  status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
  admin_remark VARCHAR(500),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
