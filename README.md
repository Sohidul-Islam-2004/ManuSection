# Food Place – Cashier Billing

Requires Node 18+ and a running MongoDB (default `mongodb://127.0.0.1:27017/foodplace`, override with `MONGO_URI`).

    npm install
    npm start        # http://localhost:3000

Set cashier credentials and a private session-signing key in the ignored `.env` file before starting:

    CASHIER_USERNAME=cashier
    CASHIER_PASSWORD=replace-with-a-strong-password
    SESSION_SECRET=replace-with-a-long-random-secret

The login screen has separate **ক্যাশিয়ার / অ্যাডমিন** and **ওয়েটার** options. After signing in as cashier, add a waiter by name from the **ওয়েটার** page. The app creates a waiter ID and six-digit PIN; give these credentials to the waiter when they are shown. PINs are stored as password hashes and cannot be viewed again; use **নতুন PIN** to issue a replacement. Cashiers can also suspend or reactivate waiter accounts. Existing waiter accounts without an ID can receive one when their PIN is reset.

Waiters can only submit table orders and view their own order history, confirmation status, and bonus by date. Cashier-only pages and APIs are role-restricted. Sessions last eight hours; configure `SESSION_SECRET` to keep them valid across server restarts.

Waiter bonus: 5 BDT per non-parcel ★ item, plus 5 BDT per full 500 BDT of non-parcel regular-item sales, split equally among the table's waiters. Parcel items count toward the customer bill but not waiter bonuses.
