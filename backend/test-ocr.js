
const sharp = require("sharp");
const path = require("path");
const fs = require("fs");

const {
    extractDocumentText,
    closeOCRWorker
} = require("./services/ocrService");

async function testOCR() {
    const testImage = path.join(__dirname, "ocr-test.png");

    try {
        // Create a dummy document image.
        const svg = `
        <svg width="900" height="300">
            <rect width="100%" height="100%" fill="white"/>
            <text x="40" y="90" font-size="42" fill="black">
                YOJANA MITHRA OCR TEST
            </text>
            <text x="40" y="170" font-size="34" fill="black">
                Name: Ravi Kumar
            </text>
            <text x="40" y="230" font-size="34" fill="black">
                Village: Pedapudi
            </text>
        </svg>`;

        await sharp(Buffer.from(svg)).png().toFile(testImage);

        console.log("Test image created.");

        const text = await extractDocumentText(
            testImage,
            "image/png"
        );

        console.log("\nOCR EXTRACTED TEXT:\n");
        console.log(text);

    } catch (error) {
        console.error("OCR test failed:", error.message);

    } finally {
        await closeOCRWorker();

        if (fs.existsSync(testImage)) {
            fs.unlinkSync(testImage);
        }
    }
}

testOCR();
