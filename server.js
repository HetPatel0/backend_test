import express from  "express"
import dotenv from "dotenv"
import cors from "cors"
import authRoutes from "./routes/authRoutes.js"
import userRoutes from "./routes/userRoutes.js"
import ticketRoutes from "./routes/ticketRoutes.js"

dotenv.config()

const app = express()
app.use(cors())
app.use(express.json())

// app.get('/' ,(req,res) =>{
//     res.send("Backend running");
// })
app.use('/auth', authRoutes)
app.use('/users', userRoutes)
app.use('/tickets', ticketRoutes)
// app.use('/', authRoutes)
app.listen(process.env.PORT ,()=>{
        console.log("server running")
})
