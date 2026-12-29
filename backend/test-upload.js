
const fs = require("fs/promises");
const path = require("path");

const {
    validateUploadedFile
} = require("./services/uploadService");

const testDir = path.join(__dirname, "temp_uploads");

async function runTest() {
    // Create a dummy PDF file inside the existing folder
    const testPath = path.join(testDir, "dummy.pdf");

    try {
        await fs.writeFile(
            testPath,
            Buffer.from("%PDF-1.4\nDummy test content")
        );

        console.log("Dummy PDF created.");

        const dummyFile = {
            path: testPath,
            originalname: "dummy.pdf",
            mimetype: "application/pdf",
            size: (await fs.stat(testPath)).size
        };

        const result = await validateUploadedFile(dummyFile);

        console.log(result.message);
        console.log("Upload validation test: PASSED");

    } catch (error) {
        console.error("Test failed:", error.message);

    } finally {
        await fs.rm(testPath, { force: true });
    }
}

runTest();
