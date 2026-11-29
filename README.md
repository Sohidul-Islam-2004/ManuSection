# Food Place – Cashier Billing

Requires Node 18+ and a running MongoDB (default `mongodb://127.0.0.1:27017/foodplace`, override with `MONGO_URI`).

    npm install
    npm run seed     # loads the menu + 2 sample waiters
    npm start        # http://localhost:3000

Waiter bonus: 5 tk per piece of ★ (special) items + 5 tk per full 500 tk of other sales, split equally among the table's waiters.
