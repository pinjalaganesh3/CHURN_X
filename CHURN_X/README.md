# CHURN//X — Customer Retention Intelligence

See the risk. Understand the signal.

This lean package contains only the running application, required IBM Telco data, trained Logistic Regression artifact, and local/Vercel configuration. Academic documents, notebooks, tests, duplicate datasets, and archives are intentionally excluded.

## Run locally

Prerequisites: Python 3.11+ and Node.js 20+.

```bash
python -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
npm ci
npm run dev
```

Open http://localhost:5173. The API runs on port 8000 and Vite proxies `/api` requests. The trained model is included; no initial training command is required.

On Windows, activate `.venv\Scripts\activate`, then run the API and frontend commands from `package.json` in separate terminals.

## Deploy to Vercel

Upload the extracted `CHURN_X` folder contents to a GitHub repository, then import that repository into Vercel. Keep the repository root as the project root. `vercel.json` builds the frontend and routes `/api/*` to FastAPI. No environment variables are required.

Vercel serverless writes are temporary. Bundled results remain available, but uploaded data, retrained models, and SQLite events may not persist across cold starts. Local hosting provides full persistence.

## Included

- Eight application workspaces: command center, customer universe, dataset engine, EDA, ML reactor, risk scanner, evaluation, and retention.
- React, TypeScript, Vite, Tailwind, Three.js, D3, Recharts, and Plotly frontend.
- FastAPI, Pandas, NumPy, scikit-learn, SQLite, and Joblib backend.
- Original IBM Telco CSV and model-derived prediction scores.
- Fitted Logistic Regression pipeline and genuine measured results.

IBM source and usage terms: https://github.com/IBM/telco-customer-churn-on-icp4d
