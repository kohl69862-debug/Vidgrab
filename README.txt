VidGrab - deploy steps (Render.com, free)
1. Make a free account at github.com, create a new repository, upload ALL files of this folder (keep the public folder).
2. Make a free account at render.com -> New -> Web Service -> connect that GitHub repo.
3. Runtime: Docker (it detects the Dockerfile automatically). Plan: Free. Click Create.
4. Wait 3-5 minutes. Render gives you a public link like https://vidgrab.onrender.com - that is your live website.
Test locally (optional): install Node.js and yt-dlp, run: npm install && npm start, open http://localhost:3000
