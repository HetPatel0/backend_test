import express from "express"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import { prisma } from "../lib/prisma.js"

const router = express.Router()
const allowedRoles = ["MANAGER", "SUPPORT", "USER"]

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized" })
    }

    const token = authHeader.split(" ")[1]
    const payload = jwt.verify(token, process.env.JWT_SECRET)

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { role: true }
    })

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" })
    }

    req.user = {
      id: user.id,
      role: user.role.name
    }

    next()
  } catch (error) {
    return res.status(401).json({ message: "Unauthorized" })
  }
}

function requireManager(req, res, next) {
  if (req.user.role !== "MANAGER") {
    return res.status(403).json({ message: "Forbidden: MANAGER only" })
  }
  next()
}

router.post("/", requireAuth, requireManager, async (req, res) => {
  try {
    const { name, email, password, role } = req.body
    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: "All fields required" })
    }

    const normalizedRole = String(role).trim().toUpperCase()
    if (!allowedRoles.includes(normalizedRole)) {
      return res.status(400).json({ message: "Invalid role" })
    }

    const existingUser = await prisma.user.findUnique({
      where: { email }
    })
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: {
          connectOrCreate: {
            where: { name: normalizedRole },
            create: { name: normalizedRole }
          }
        }
      },
      include: { role: true }
    })

    return res.status(201).json({
      message: "User created",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name
      }
    })
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

router.get("/", requireAuth, requireManager, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        created_at: true,
        role: {
          select: {
            name: true
          }
        }
      },
      orderBy: {
        id: "asc"
      }
    })

    return res.json({
      users: users.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        created_at: user.created_at,
        role: user.role.name
      }))
    })
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

export default router
