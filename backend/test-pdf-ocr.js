
const sharp = require("sharp");
const { PDFDocument } = require("pdf-lib");
const path = require("path");
const fs = require("fs");

const {
    extractDocumentText,
    closeOCRWorker
} = require("./services/ocrService");

async function testPDF() {
    const imagePath = path.join(__dirname, "dummy-scan.png");
    const pdfPath = path.join(__dirname, "dummy-scan.pdf");

    try {
        const svg = `
        <svg width="900" height="400">
            <rect width="100%" height="100%" fill="white"/>
            <text x="40" y="100" font-size="42" fill="black">
                YOJANA MITHRA PDF TEST
            </text>
            <text x="40" y="190" font-size="34" fill="black">
                Applicant: Ravi Kumar
            </text>
            <text x="40" y="260" font-size="34" fill="black">
                Village: Pedapudi
            </text>
        </svg>`;

        await sharp(Buffer.from(svg))
            .png()
            .toFile(imagePath);

        const pdf = await PDFDocument.create();
        const page = pdf.addPage([450, 200]);

        const imageBytes = fs.readFileSync(imagePath);
        const embeddedImage = await pdf.embedPng(imageBytes);

        page.drawImage(embeddedImage, {
            x: 0,
            y: 0,
            width: 450,
            height: 200
        });

        fs.writeFileSync(pdfPath, await pdf.save());

        console.log("Dummy scanned PDF created.");

        const extractedText = await extractDocumentText(
            pdfPath,
            "application/pdf"
        );

        console.log("\nPDF OCR RESULT:\n");
        console.log(extractedText);

    } catch (error) {
        console.error("PDF OCR test failed:", error);

    } finally {
        await closeOCRWorker();

        for (const file of [imagePath, pdfPath]) {
            if (fs.existsSync(file)) {
                fs.unlinkSync(file);
            }
        }
    }
}

testPDF();
