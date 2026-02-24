// to run server
node server.js
env is not hidden db link is provided to use database 


//register new user 
--> /auth/register

  {
  "name": "asd",
  "email": "asd@gmail.com",
  "password": "asd",
  "role": "MANAGER"
}

--> /auth/login

  {
  "name": "asd",
  "email": "asd@gmail.com",
  "password": "asd",
  "role": "MANAGER"
}
return token 

//manager role can  access all user and add user
get --> /user
post -->/user

    
  {
  "name": "asd",
  "email": "asd@gmail.com",
  "password": "asd",
  "role": "MANAGER"
}

-- ticket --
get --> /tickets
post --> /tickets
example
{

  "title": "Laptop not booting",
  "description": "My office laptop does not start after update",

  "status": "OPEN",
  "priority": "MEDIUM",

  "createdBy": {
   "name": "Amit Patel",
    "role": "USER"
  },

  "assignedTo": {
   "name": "Neha Shah",
    "role": "SUPPORT"
  },

  "comments": [
    {
     "authorName": "Neha Shah",
      "authorRole": "SUPPORT",
      "comment": "We are checking the issue"
    }
  ],

  "statusLogs": [
    {
      "oldStatus": "OPEN",
      "newStatus": "IN_PROGRESS",
      "changedBy": {
       "name": "Neha Shah",
        "role": "SUPPORT"
      }
    }
  ]

}

--> PATCH --> /tickets/:id/assign
-->PATCH -->  /tickets/:id/status
make status from OPEN--> IN_PROGRESS --> RESOLVED -->CLOSED
this endpoint for updating status 


