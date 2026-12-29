const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, "..", ".env")
});

const mongoose = require("mongoose");
const ApplicationForm = require("../models/ApplicationForm");

async function main() {
    await mongoose.connect(process.env.MONGODB_URI);

    const form = await ApplicationForm.findById(
        "6b3413f94ec9fd4676f381cb"
    );

    if (!form) {
        throw new Error("Application form not found.");
    }

    form.fields = [
        {
            fieldName: "applicantName",
            fieldLabel: "Applicant Name",
            fieldType: "text",
            required: true
        },
        {
            fieldName: "dateOfBirth",
            fieldLabel: "Date of Birth",
            fieldType: "date",
            required: true
        },
        {
            fieldName: "mobileNumber",
            fieldLabel: "Mobile Number",
            fieldType: "number",
            required: true
        },
        {
            fieldName: "address",
            fieldLabel: "Address",
            fieldType: "text",
            required: true
        },
        {
            fieldName: "annualIncome",
            fieldLabel: "Annual Income",
            fieldType: "number",
            required: true
        }
    ];

    await form.save();

    console.log("Demo fields added successfully!");
    console.log("Total fields:", form.fields.length);

    await mongoose.disconnect();
}

main().catch(async error => {
    console.error(error.message);
    await mongoose.disconnect();
    process.exit(1);
});