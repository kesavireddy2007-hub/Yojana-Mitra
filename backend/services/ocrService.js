
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { createWorker } = require("tesseract.js");

let worker = null;
let workerPromise = null;

// Initialize OCR engine once and reuse it.
async function getOCRWorker() {
    if (worker) return worker;

    if (!workerPromise) {
        workerPromise = (async () => {
            const newWorker = await createWorker(["eng", "tel"]);
            worker = newWorker;
            return newWorker;
        })();
    }

    return workerPromise;
}

// Preprocess images to improve OCR accuracy.
async function preprocessImage(inputPath) {
    const metadata = await sharp(inputPath).metadata();

    if (
        !metadata.width ||
        !metadata.height ||
        metadata.width > 10000 ||
        metadata.height > 10000 ||
        metadata.width * metadata.height > 40000000
    ) {
        throw new Error("Image dimensions are too large or invalid.");
    }

    return sharp(inputPath)
        .rotate()
        .greyscale()
        .normalize()
        .png()
        .toBuffer();
}

// Extract text from an image.
async function extractTextFromImage(inputPath) {
    const processedImage = await preprocessImage(inputPath);
    const ocrWorker = await getOCRWorker();

    const result = await ocrWorker.recognize(processedImage);

    return result.data.text || "";
}

// Extract text from a PDF.
// First try embedded PDF text. If unavailable, render pages and use OCR.
async function extractTextFromPDF(inputPath) {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const canvasModule = require("@napi-rs/canvas");

    const data = new Uint8Array(fs.readFileSync(inputPath));

    const loadingTask = pdfjs.getDocument({
        data,
        useSystemFonts: true
    });

    const pdf = await loadingTask.promise;

    if (pdf.numPages > 20) {
        await loadingTask.destroy();
        throw new Error("PDF exceeds the maximum of 20 pages.");
    }

    let extractedText = "";

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const textContent = await page.getTextContent();

        const pageText = textContent.items
            .map(item => item.str || "")
            .join(" ")
            .trim();

        if (pageText.length > 30) {
            extractedText += `\n\nPage ${pageNumber}:\n${pageText}`;
        } else {
            const viewport = page.getViewport({ scale: 1.5 });

            const canvas = canvasModule.createCanvas(
                Math.ceil(viewport.width),
                Math.ceil(viewport.height)
            );

            const context = canvas.getContext("2d");

            await page.render({
                canvasContext: context,
                viewport
            }).promise;

            const imageBuffer = await canvas.encode("png");
            const ocrWorker = await getOCRWorker();

            const result = await ocrWorker.recognize(imageBuffer);

            extractedText += `\n\nPage ${pageNumber}:\n${result.data.text || ""}`;
        }

        page.cleanup();
    }

    await loadingTask.destroy();

    return extractedText.trim();
}

// Main function: select OCR method based on file type.
async function extractDocumentText(filePath, mimeType) {
    if (!fs.existsSync(filePath)) {
        throw new Error("Document not found.");
    }

    if (mimeType === "application/pdf") {
        return extractTextFromPDF(filePath);
    }

    if (
        mimeType === "image/jpeg" ||
        mimeType === "image/png"
    ) {
        return extractTextFromImage(filePath);
    }

    throw new Error("Unsupported document format.");
}

// Stop OCR worker when shutting down the application.
async function closeOCRWorker() {
    if (worker) {
        await worker.terminate();
        worker = null;
        workerPromise = null;
    }
}

module.exports = {
    extractDocumentText,
    closeOCRWorker
};
