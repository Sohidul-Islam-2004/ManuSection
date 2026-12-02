# Food Place – Cashier Billing

Requires Node 18+ and a running MongoDB (default `mongodb://127.0.0.1:27017/foodplace`, override with `MONGO_URI`).

    npm install
    npm start        # http://localhost:3000

Set cashier credentials and a private session-signing key in the ignored `.env` file before starting:

    CASHIER_USERNAME=cashier
    CASHIER_PASSWORD=replace-with-a-strong-password
    SESSION_SECRET=replace-with-a-long-random-secret

After signing in as cashier, add waiter names with a password from the **ওয়েটার** page. Existing waiter records can receive a login password from the **পাসওয়ার্ড সেট** action. Waiters can submit orders, view their own active/completed orders and bonus by date, and change their password from **আমার হিসাব**. Cashier-only pages and APIs are role-restricted. Sessions last eight hours; configure `SESSION_SECRET` to keep them valid across server restarts.

Waiter bonus: 5 BDT per non-parcel ★ item, plus 5 BDT per full 500 BDT of non-parcel regular-item sales, split equally among the table's waiters. Parcel items count toward the customer bill but not waiter bonuses.
