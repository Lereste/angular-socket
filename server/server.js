const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ['http://localhost:4200', 'http://192.168.103.14:4200'],
    methods: ['GET', 'POST'],
  }
});

const users = new Map(); // Map name -> socket.id

io.on('connection', socket => {
  console.log('🔌 Socket connected');

  socket.on('join', ({name, allUsernames}) => {
    users.set(name, socket.id);

    io.emit('onlineUsers', Array.from(users.keys())); // Just online user
    io.emit('allUsers', allUsernames) // All user
  });

  socket.on('message', ({ to, from, message }) => {
    const toSocketId = users.get(to);
    if (toSocketId) {
      io.to(toSocketId).emit('message', { from, message });
    }
  });

  socket.on('typing', ({ to, from }) => {
    const toSocketId = users.get(to);
    if (toSocketId) {
      io.to(toSocketId).emit('typing', { from });
    }
  });

  socket.on('disconnect', () => {
    // Remove user by value
    for (const [name, id] of users.entries()) {
      if (id === socket.id) {
        users.delete(name);
        break;
      }
    }
    io.emit('onlineUsers', Array.from(users.keys()));
    console.log('❌ User disconnected');
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
});
