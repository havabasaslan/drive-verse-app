# DriveVerse - Premium Car Rental Platform

A full-stack car rental application built with **Node.js**, **Express**, **PostgreSQL**, **Prisma**, and **Redis**.

## 🚀 Quick Start (Docker)

The easiest way to run the project is using Docker. You don't need to install Node.js or PostgreSQL manually.

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running.

### Installation

1. **Clone the repository** (or extract the project folder):
   ```bash
   git clone https://github.com/havabasaslan/drive-verse-app.git
   cd rent-a-car
   ```

2. **Configure Environment**:
   Create a `.env` file in the root directory. You can copy the following template:

   ```ini
   # Server Port
   PORT=3000
   NODE_ENV=development

   # Database Connection (Docker internal hostname is 'postgres')
   DATABASE_URL="postgresql://driveverse:driveverse123@postgres:5432/driveverse"
     # Redis Connection (Docker internal hostname is 'redis')
   REDIS_URL="redis://redis:6379"


   SMTP_HOST=***
   SMTP_PORT=***
   SMTP_USER=***
   SMTP_PASS=***

   # Session Secret (Change this in production)
   SESSION_SECRET="rent_a_car_drive_verse_app_2026"
   
   ```

3. **Run with Docker**:
   Open a terminal in the project root and run:
   ```bash
   docker-compose up --build
   ```
   *This command builds the application, starts the database and Redis, runs migrations, and starts the server.*

4. **Access the Application**:
   Open your browser and go to: [http://localhost:3000](http://localhost:3000)

---

**Default Admin Credentials:**
- Email: `admin@driveverse.com`
- Password: `Admin123!`

**Default Customer Credentials:**

- Email: `john@example.com`
- Password: `Customer123!`
---

## 🛠️ Management & Troubleshooting

- **Stop the app**: Press `Ctrl+C` in the terminal where it's running.
- **Remove containers** (to reset everything):
  ```bash
  docker-compose down -v
  ```
  *(The `-v` flag removes the database volume, deleting all data)*

- **View Logs**:
  ```bash
  docker-compose logs -f app
  ```

---

## 🏗️ Architecture

- **Backend**: Node.js, Express.js (Built with MVC pattern for scalability)
- **Database**: PostgreSQL (Managed via Prisma ORM)
- **Caching/Sessions**: Redis (High-performance session management)
- **Frontend**: EJS Templates & Custom CSS (Server-side rendering)
- **Logging**: Winston & Morgan (Comprehensive system and HTTP request logging)
- **Containerization**: Docker & Docker Compose (Full environment orchestration)
- **Authentication**: Session-based Auth (Securely stored in Redis)
- **Data Validation**: Joi (Strict schema validation for all incoming requests)
- **Email Service**: Nodemailer (Automated transactional emails)


