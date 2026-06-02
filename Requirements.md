# **PRD: Finance Sentinel MVP (Emergent Categorization)**

## **1\. Product Overview**

**Finance Sentinel** is an autonomous agent designed to surface "financial signals" hidden in a user’s inbox. Instead of using rigid folders, it uses an LLM to identify any email that provides a monetary benefit (discounts, rewards, credits) or requires a financial action (trial renewals, upcoming bills).

### **Category**

The agent must analyze every email and determine if it fits one of these four categories. If it fits none, it is ignored.

- **Merchant Promotions:** sales pr discounts from preferred brands, brands, etc  
- **Credit Card Rewards:** such as 5% back on Home Improvement  
- **Subscription Management:** Free trial sign-ups or "upcoming renewal" notices

---

## **2\. Technical Stack**

* **Environment:** Node.js (Latest LTS)  
* **APIs:** \* **Google Gmail API:** For message retrieval (OAuth2).  
  * **Anthropic API (Claude 3.5 Sonnet):** For categorization and summarization.  
* **Frontend:** Vite \+ React \+ Tailwind CSS (Minimalist/Wabi-sabi aesthetic).  
* **Data Storage:** Local processed\_emails.json for the MVP.

For the future version, this program will be able to monitor the incoming emails and sort them out automatically.  
---

## **3\. Functional Requirements**

### **Phase 1: Data Ingestion & Sanitization**

* **Auth:** Implement a local OAuth2 flow to generate a token.json.  
* **Fetch:** Retrieve the **last 50 messages** from the user's "Promotions" and "Inbox" categories.  
* **Sanitize:** \* Strip HTML tags, CSS, and Scripts.  
  * Truncate bodies to \~2000 characters to optimize token usage while preserving core offer details.  
  * Extract metadata: Subject, Sender, Date, and ThreadID.

### **Phase 2: The Reasoning Engine (LLM)**

The agent must process the batch of 50 emails using a **Discovery Prompt**:

* **Task:** Identify emails with "Financial Value" (defined as above).  
* **Output:** A structured JSON object.  
* **Fields required per email:**  
  * emergent\_category: use defined category as above  
  * financial\_signal: The specific "So What?" (e.g., "20% off at Sports Basement").  
  * deadline: Any expiration date found (YYYY-MM-DD).  
  * reasoning: A brief explanation of why this email was flagged.  
  * confidence\_score: 0.0 to 1.0.

### **Phase 3: The "Finance Feed" Dashboard**

A dedicated, clean space to view the results:

* **Grouped View:** Emails clustered by their categories.  
* Email Overview: Financial signal, deadline, reasoning  
* **Direct Link:** Each card must contain a deep link to the original email (https://mail.google.com/mail/u/0/\#inbox/\[ThreadID\]).  
* **Visual Priority:** Highlight emails with upcoming deadlines (e.g., trials expiring within 72 hours).

---

## **4\. Execution Guide for Claude Code**

To start building, run these commands in your terminal one by one:

**Step 1: Scaffolding & Auth**

"Build a Node.js project that uses the Google Gmail API. Implement OAuth2 to let me sign in and save a token.json. Create a script that fetches the snippets and bodies of my last 50 emails."

**Step 2: The Reasoning Logic**

"Create a module that takes these 50 emails and sends them to the Anthropic API. Use a system prompt to identify emails with financial value. The agent should invent its own category names based on the content. Return a JSON with the category, a summary, and an expiration date."

**Step 3: The Frontend**

"Build a React \+ Tailwind dashboard using Vite. It should read the JSON output from the previous step and display the emails in a minimalist grid. Group them by the 'emergent\_category' the LLM created. Make the design feel clean and calm."  
---

### **A Note on Privacy**

Since this handles your actual emails, remind Claude Code to add .env to the .gitignore immediately to keep your CLIENT\_ID and CLIENT\_SECRET safe.