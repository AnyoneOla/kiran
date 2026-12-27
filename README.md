# Kiran website

A one-page site with a live 3D model of the Kiran desk robot. No server needed.

## Look at it
Run `npm install`, then `npm run dev` and open http://127.0.0.1:5173.

The dev server rebuilds `assets/app.js` when source files change. To create the production bundle without starting the server, run `npm run build`.

## Put it on GitHub Pages
1. Create a public repository, for example `kiran`.
2. In this folder:
   ```
   git init -b main
   git add .
   git commit -m "Kiran website"
   git remote add origin https://github.com/<your-username>/kiran.git
   git push -u origin main
   ```
3. On GitHub: Settings → Pages → Source "Deploy from a branch" → `main`, folder `/ (root)`.

Publishing also makes the 3D shape in `assets/model.js` and `assets/app.js` public.

## Turn on reservations
Make a Google Form or Tally form and paste its link into `assets/config.js`.

## Edit
- Text: `index.html`
- Colours and layout: `assets/style.css`
- Talk to Kiran page: `talk/index.html` and `src/talk.js`; recorded replies are in `talk/voice/`
- 3D, camera angles, moods, dance: `src/`, then run `npm install && npm run build`
