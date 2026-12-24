const path = require("path");
const dotenv = require("dotenv");
dotenv.config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const requestRoutes = require("./routes/requestRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { seedInitialAdmin } = require("./utils/seedAdmin");
const { seedSystemRoles } = require("./utils/roleService");
const { initializeCache } = require("./utils/cache");

initializeCache();
connectDB().then(async () => {
  await seedSystemRoles();
  await seedInitialAdmin();
});

const app = express();
app.set("trust proxy", 1);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again later." },
});

const allowedOrigins = process.env.CLIENT_URL
  ? [process.env.CLIENT_URL, "http://localhost:5173"]
  : "*";
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());
app.use("/api", apiLimiter);

app.get("/api/health", (req, res) => res.json({ message: "Server running" }));
app.use("/api/auth", authRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/admin", adminRoutes);

const basePort = parseInt(process.env.PORT, 10) || 5000;
const maxPort = basePort + 10;

const tryListen = (port) => {
  const server = app.listen(port, () =>
    console.log(`Server listening on port ${port}`),
  );

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      const nextPort = port + 1;
      if (nextPort <= maxPort) {
        console.warn(
          `Port ${port} is already in use${process.env.PORT ? ` (requested by PORT=${process.env.PORT})` : ""}, trying ${nextPort} instead...`,
        );
        tryListen(nextPort);
        return;
      }

      console.error(
        `Ports ${basePort} through ${maxPort} are all in use. Please stop existing services or set PORT to an available port.`,
      );
      process.exit(1);
    }

    console.error(error);
    process.exit(1);
  });
};

tryListen(basePort);
