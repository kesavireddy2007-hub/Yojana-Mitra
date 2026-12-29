
require("dotenv").config();

const {
    hashPassword,
    verifyPassword
} = require("./services/authService");

async function testAuthentication() {
    try {
        const testPassword = "YojanaMithra_Test@2026";

        // Hash the password
        const hashedPassword = await hashPassword(testPassword);

        console.log("Password hashing successful.");

        // Verify the password
        const isValid = await verifyPassword(
            testPassword,
            hashedPassword
        );

        console.log(
            isValid
                ? "Password verification successful."
                : "Password verification failed."
        );

        // Test incorrect password
        const isWrongPasswordValid = await verifyPassword(
            "WrongPassword123!",
            hashedPassword
        );

        console.log(
            !isWrongPasswordValid
                ? "Incorrect password rejected successfully."
                : "Security test failed."
        );

        if (isValid && !isWrongPasswordValid) {
            console.log("Authentication test: PASSED");
        }

    } catch (error) {
        console.error("Authentication test failed:", error.message);
    }
}

testAuthentication();
