import express from "express"
import jwt from "jsonwebtoken"
import { prisma } from "../lib/prisma.js"

const router = express.Router()

const ticketPriorities = ["LOW", "MEDIUM", "HIGH"]
const ticketStatuses = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: {
    select: {
      name: true
    }
  }
}

const ticketInclude = {
  createdBy: { select: userSelect },
  assignedTo: { select: userSelect }
}

function normalizeEnumValue(value) {
  if (typeof value !== "string") {
    return ""
  }

  return value.trim().toUpperCase()
}

function parsePositiveInt(value) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null
  }

  return parsed
}

function mapUser(user) {
  if (!user) {
    return null
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role?.name ?? null
  }
}

function mapTicket(ticket) {
  return {
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    status: ticket.status,
    priority: ticket.priority,
    created_by: ticket.created_by,
    assigned_to: ticket.assigned_to,
    created_at: ticket.created_at,
    createdBy: mapUser(ticket.createdBy),
    assignedTo: mapUser(ticket.assignedTo)
  }
}

function mapComment(comment) {
  return {
    id: comment.id,
    ticket_id: comment.ticket_id,
    user_id: comment.user_id,
    comment: comment.comment,
    created_at: comment.created_at,
    user: mapUser(comment.user)
  }
}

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

function canAccessTicketComments(ticket, user) {
  if (user.role === "MANAGER") {
    return true
  }

  if (user.role === "SUPPORT") {
    return ticket.assigned_to === user.id
  }

  if (user.role === "USER") {
    return ticket.created_by === user.id
  }

  return false
}

router.post("/", requireAuth, async (req, res) => {
  try {
    if (!["USER", "MANAGER"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const { title, description, priority } = req.body
    const normalizedPriority = normalizeEnumValue(priority)

    if (typeof title !== "string" || title.trim().length < 5) {
      return res.status(400).json({ message: "Title must be at least 5 characters" })
    }

    if (typeof description !== "string" || description.trim().length < 10) {
      return res.status(400).json({ message: "Description must be at least 10 characters" })
    }

    if (!ticketPriorities.includes(normalizedPriority)) {
      return res.status(400).json({ message: "Invalid priority" })
    }

    const ticket = await prisma.ticket.create({
      data: {
        title: title.trim(),
        description: description.trim(),
        priority: normalizedPriority,
        created_by: req.user.id
      },
      include: ticketInclude
    })

    return res.status(201).json(mapTicket(ticket))
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

router.get("/", requireAuth, async (req, res) => {
  try {
    const where = {}

    if (req.user.role === "SUPPORT") {
      where.assigned_to = req.user.id
    } else if (req.user.role === "USER") {
      where.created_by = req.user.id
    } else if (req.user.role !== "MANAGER") {
      return res.status(403).json({ message: "Forbidden" })
    }

    const tickets = await prisma.ticket.findMany({
      where,
      include: ticketInclude,
      orderBy: { created_at: "desc" }
    })

    return res.json(tickets.map(mapTicket))
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

router.patch("/:id/assign", requireAuth, async (req, res) => {
  try {
    if (!["MANAGER", "SUPPORT"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const ticketId = parsePositiveInt(req.params.id)
    if (!ticketId) {
      return res.status(400).json({ message: "Invalid ticket id" })
    }

    const userId = parsePositiveInt(req.body.userId)
    if (!userId) {
      return res.status(400).json({ message: "userId must be a positive integer" })
    }

    const [ticket, assignee] = await Promise.all([
      prisma.ticket.findUnique({ where: { id: ticketId } }),
      prisma.user.findUnique({
        where: { id: userId },
        include: { role: true }
      })
    ])

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" })
    }

    if (!assignee) {
      return res.status(404).json({ message: "Assignee not found" })
    }

    if (assignee.role.name === "USER") {
      return res.status(400).json({ message: "Tickets cannot be assigned to USER role" })
    }

    const updatedTicket = await prisma.ticket.update({
      where: { id: ticketId },
      data: { assigned_to: userId },
      include: ticketInclude
    })

    return res.json(mapTicket(updatedTicket))
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

router.patch("/:id/status", requireAuth, async (req, res) => {
  try {
    if (!["MANAGER", "SUPPORT"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const ticketId = parsePositiveInt(req.params.id)
    if (!ticketId) {
      return res.status(400).json({ message: "Invalid ticket id" })
    }

    const newStatus = normalizeEnumValue(req.body.status)
    if (!ticketStatuses.includes(newStatus)) {
      return res.status(400).json({ message: "Invalid status" })
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId }
    })

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" })
    }

    const oldIndex = ticketStatuses.indexOf(ticket.status)
    const newIndex = ticketStatuses.indexOf(newStatus)

    if (newIndex !== oldIndex + 1) {
      return res.status(400).json({
        message: "Invalid status transition. Allowed path: OPEN -> IN_PROGRESS -> RESOLVED -> CLOSED"
      })
    }

    const updatedTicket = await prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id: ticketId },
        data: { status: newStatus },
        include: ticketInclude
      })

      await tx.ticketStatusLog.create({
        data: {
          ticket_id: ticketId,
          old_status: ticket.status,
          new_status: newStatus,
          changed_by: req.user.id
        }
      })

      return updated
    })

    return res.json(mapTicket(updatedTicket))
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

router.delete("/:id", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "MANAGER") {
      return res.status(403).json({ message: "Forbidden" })
    }

    const ticketId = parsePositiveInt(req.params.id)
    if (!ticketId) {
      return res.status(400).json({ message: "Invalid ticket id" })
    }

    try {
      await prisma.ticket.delete({
        where: { id: ticketId }
      })
    } catch (error) {
      if (error?.code === "P2025") {
        return res.status(404).json({ message: "Ticket not found" })
      }
      throw error
    }

    return res.status(204).send()
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

router.post("/:id/comments", requireAuth, async (req, res) => {
  try {
    const ticketId = parsePositiveInt(req.params.id)
    if (!ticketId) {
      return res.status(400).json({ message: "Invalid ticket id" })
    }

    const commentText = typeof req.body.comment === "string" ? req.body.comment.trim() : ""
    if (!commentText) {
      return res.status(400).json({ message: "Comment is required" })
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId }
    })

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" })
    }

    if (!canAccessTicketComments(ticket, req.user)) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const comment = await prisma.ticketComment.create({
      data: {
        ticket_id: ticketId,
        user_id: req.user.id,
        comment: commentText
      },
      include: {
        user: { select: userSelect }
      }
    })

    return res.status(201).json(mapComment(comment))
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

router.get("/:id/comments", requireAuth, async (req, res) => {
  try {
    const ticketId = parsePositiveInt(req.params.id)
    if (!ticketId) {
      return res.status(400).json({ message: "Invalid ticket id" })
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId }
    })

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" })
    }

    if (!canAccessTicketComments(ticket, req.user)) {
      return res.status(403).json({ message: "Forbidden" })
    }

    const comments = await prisma.ticketComment.findMany({
      where: { ticket_id: ticketId },
      include: {
        user: { select: userSelect }
      },
      orderBy: { created_at: "asc" }
    })

    return res.json(comments.map(mapComment))
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" })
  }
})

export default router
