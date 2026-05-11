import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import multer from 'multer';
import * as xlsx from 'xlsx';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from "@google/genai";
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;
  const upload = multer({ storage: multer.memoryStorage() });

  app.use(express.json());

  // API Endpoints
  app.post("/api/upload", upload.single('file'), (req: any, res) => {
    console.log(`Received upload request for: ${req.file?.originalname}`);
    try {
      if (!req.file) throw new Error("No file uploaded");
      
      let data: any[] = [];
      const buffer = req.file.buffer;

      try {
        const workbook = xlsx.read(buffer, { type: 'buffer' });
        const sheetName = workbook.SheetNames[0];
        data = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);
        console.log(`Parsed ${data.length} rows from ${req.file.originalname}`);
      } catch (parseError) {
        console.error("XLSX Parse Error:", parseError);
        throw new Error("Failed to parse file. Ensure it is a valid CSV or XLSX.");
      }

      // The "Pandas Engine" Logic (Ported to TS for runtime)
      const processed = data.map((row, index) => {
        try {
          return {
            date: row.date || row.Date || row.DATE,
            category: row.category || row.Category || row.CATEGORY || 'Other',
            amount: parseFloat(row.amount || row.Amount || row.AMOUNT || 0),
            method: row.payment_method || row.payment_Method || row['Payment Method'] || row.method || row.Method || 'Cash',
            description: row.description || row.Description || row.DESCRIPTION || ''
          };
        } catch (rowError) {
          console.warn(`Error processing row ${index}:`, rowError);
          return null;
        }
      }).filter((r): r is any => r !== null && r.date && !isNaN(r.amount));

      console.log(`Sending ${processed.length} processed transactions`);
      res.json({ success: true, count: processed.length, data: processed });
    } catch (error) {
      console.error("Upload Error:", error);
      res.status(500).json({ success: false, message: (error as Error).message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Finance Engine running on http://localhost:${PORT}`);
  });
}

startServer();
