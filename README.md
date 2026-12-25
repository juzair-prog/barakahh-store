# Barakahh Store

Firebase project: `barakahh-store`

Included:
- Storefront that loads non-hidden products from Firestore, with a featured-product fallback
- Customer email/password login and account creation
- Cart, colour/size selection and checkout for COD or UPI confirmation
- Customer order history for the signed-in customer
- Firebase Email/Password admin login
- Admin dashboard, manual orders and product management
- Firestore rules for public product reads, customer-owned orders and admin-only management

Important:
- Publish `firestore.rules` in Firebase Console → Firestore Database → Rules before testing live customer checkout. Updating the file in GitHub does not deploy the rules automatically.
- Website checkout creates a `Confirmed` order in the existing `orders` collection so it appears in Manage Orders.
- UPI checkout does not collect payment online yet; the admin confirms payment with the customer.
- Verify stock and amount before dispatch.

Do not add Firebase service-account private keys to this repository.
