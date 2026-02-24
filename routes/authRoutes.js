import express from "express"
import bcrypt  from "bcryptjs"
import jwt from "jsonwebtoken"
import {prisma} from "../lib/prisma.js"

const router = express.Router();
const allowedRoles = ["MANAGER", "SUPPORT", "USER"];

router.post("/register", async (req, res) => {
  try {
    const { email, password ,name, role } = req.body

    if (!email || !password || !name || !role) {
      return res.status(400).json({ message: "All fields required" })
    }

    const normalizedRole = String(role).trim().toUpperCase();
    if (!allowedRoles.includes(normalizedRole)) {
      return res.status(400).json({ message: "Invalid role" });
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
        email,
        password: hashedPassword,
        name,
        role: {
          connectOrCreate: {
            where: { name: normalizedRole },
            create: { name: normalizedRole }
          }
        }
      }
    })

    res.status(201).json({
      message: "User created",
      userId: user.id
    })
  } catch (error) {
    res.status(500).json({ message: "Server error" })
  }
})


router.post('/login', async(req,res)=>{
    try {
        const { email, password } = req.body
        if (!email || !password) {
            return res.status(400).json({
                "message" : "all fields are required"
            })
        }

        const user = await prisma.user.findUnique({
            where: { email }
        })

        if (!user) {
          return res.status(400).json({ message: "Invalid credentials" })
        }

        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) {
            return res.status(400).json({"message" : "Invalid credentials"})
        }

        const token = jwt.sign(
            {userId: user.id, roleId: user.role_id},
            process.env.JWT_SECRET,
            {expiresIn:"1d"}
        )

        res.json({token})
    } catch (error) {
        res.status(500).json({"message" : "internal server error"})
    }

})

export default router
