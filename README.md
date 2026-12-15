# 🛒 Progicart — 10-Minute Hyperlocal Quick Commerce Platform

<div align="center">

[![React](https://img.shields.io/badge/Frontend-React%2018%20%7C%20Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactjs.org/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js%20%7C%20Express-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/Database-MongoDB%20Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Capacitor](https://img.shields.io/badge/Mobile-Capacitor%20v8%20(Android)-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![Cloudinary](https://img.shields.io/badge/Media-Cloudinary%20CDN-3448C5?style=for-the-badge&logo=cloudinary&logoColor=white)](https://cloudinary.com/)
[![Razorpay](https://img.shields.io/badge/Payments-Razorpay%20Gateway-02042B?style=for-the-badge&logo=razorpay&logoColor=blue)](https://razorpay.com/)

**Production-hardened Blinkit & Zepto clone engineered for 10-minute grocery delivery with dual Android APKs, dark store dispatch, atomic inventory concurrency, and real-time order tracking.**

</div>

---

## 📖 Table of Contents
1. [Ecosystem Architecture](#-ecosystem-architecture)
2. [Key Systems & Features](#-key-systems--features)
   - [Customer Mobile & Web App](#1-customer-mobile--web-app)
   - [Delivery Partner (Rider) App](#2-delivery-partner-rider-app)
   - [Admin & Dark Store Command Center](#3-admin--dark-store-command-center)
3. [Engineering & Performance Highlights](#-engineering--performance-highlights)
4. [Tech Stack](#-tech-stack)
5. [Project Structure](#-project-structure)
6. [Local Development & Setup](#-local-development--setup)
7. [Building Android APKs](#-building-android-apks)
8. [Environment Variables](#-environment-variables)
9. [Production Security Hardening](#-production-security-hardening)

---

## 🏛 Ecosystem Architecture

```mermaid
graph TD
    subgraph Client Apps
        CustomerApp[Customer Android APK\ncom.progicart.app]
        CustomerWeb[Customer Web Storefront\nReact + Vite]
        RiderApp[Rider Android APK\ncom.progicart.rider]
        AdminPortal[Admin & Hub Console\nReact SPA]
    end

    subgraph Backend Engine
        API[Express.js REST API\nRender Cloud Engine]
        JWT[Strict JWT Security & RBAC]
        DispatchEngine[120s SLA Rider Matcher\nHaversine Geolocation]
    end

    subgraph External & Cloud Infrastructure
        Mongo[(MongoDB Atlas\nCompound Indexed)]
        CloudinaryCDN[Cloudinary CDN\nAuto WebP/AVIF Storage]
        RazorpayGateway[Razorpay Gateway\nHMAC Webhook Verified]
        GeoService[OpenStreetMap / Photon\nReverse Geocoding]
    end

    CustomerApp --> API
    CustomerWeb --> API
    RiderApp --> API
    AdminPortal --> API
    API --> JWT
    API --> DispatchEngine
    API --> Mongo
    API --> CloudinaryCDN
    API --> RazorpayGateway
    API --> GeoService
```

---

## 🌟 Key Systems & Features

### 1. Customer Mobile & Web App
- **1-Click GPS Location Detection:** Auto-detects exact device coordinates with OpenStreetMap Photon reverse-geocoding into clean street, locality, and city labels.
- **Guest Customer Browsing:** Zero forced sign-in. Unauthenticated customers can set area, browse dark store inventory, and add products to cart freely.
- **120fps Hardware-Accelerated Search:** Sticky search bar with debounced instant discovery, category pills, and promotional offer banners (`WELCOME15`).
- **High-Speed Slide-Over Cart Drawer:** Real-time quantity steppers (+/-), bill breakdown (item total, standard delivery ₹15, handling ₹2, free delivery over ₹499), and delivery tips.
- **Atomic Stock Checks:** Real-time warehouse stock validation prevents overselling during high-concurrency order placement.
- **Dual Payment Integration:**
  - **Razorpay Online Payments:** UPI (Google Pay, PhonePe, Paytm), Credit/Debit Cards, Net Banking with zero client-trust server pricing.
  - **Cash on Delivery (COD):** 1-tap instant dispatch.
- **5-Stage Live Order Tracker:** Real-time order progress from `Confirmed` ➔ `Packing in Dark Store` ➔ `Out for Delivery` ➔ `Delivered` with rider details (name, phone, vehicle number).
- **Hardware Back Button Handling:** Smart mobile back stack prioritizing open modal dismissal ➔ previous page navigation ➔ 2-tap exit toast confirmation.

### 2. Delivery Partner (Rider) App (`com.progicart.rider`)
- **Runtime Flavor Detection:** Opening the Rider APK automatically bypasses the customer storefront and directly launches the **Rider Fleet Console**.
- **120-Second SLA Dispatch Engine:** Orders broadcast with audio chime notifications and an interactive 120-second countdown timer.
- **Autonomous Cascading Re-route:** If unaccepted after 120 seconds or rejected, the order auto-cascades to the next nearest active rider.
- **Dark Store Item Checklist:** Step-by-step verification of bagged items before marking `Packed & Picked Up`.
- **Customer Navigation & Call:** 1-tap dialer and delivery GPS coordinates for rapid drop-offs.
- **COD Collection Reconciliation:** Real-time cash tracking on delivery completion.
- **Self-Service KYC Onboarding:** New riders register with vehicle details and license proofs pending Admin approval.

### 3. Admin & Dark Store Command Center (`/admin`)
- **Real-Time KPI Dashboard:** Revenue metrics, order volume counters, active on-duty riders, and low-stock alerts.
- **Live Order Management:** Filter orders by status, view customer/rider details, and trigger emergency manual re-routes.
- **Product & Inventory Engine:** Full catalog CRUD, instant stock modification, automated "Out of Stock" badges, and discount pricing calculators.
- **Category & Layout Builder:** Drag-and-drop category display ordering, Home Showcase toggles, and Upper Banner vs. Left Banner layout switches.
- **Rider Fleet Verification:** Review KYC documents and approve/suspend rider accounts.

---

## ⚡ Engineering & Performance Highlights

### 🔒 Atomic Stock Decrement & Auto-Restore
```javascript
// Atomically deduct stock; rollback all items if any single item is out of stock
const updated = await Product.findOneAndUpdate(
  { _id: productId, stock: { $gte: qty } },
  { $inc: { stock: -qty } },
  { new: true }
);
```
- Orders automatically restore stock back into inventory if cancelled by the customer or admin prior to pickup.

### 🚀 High-Concurrency MongoDB Compound Indexes
```javascript
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, 'assignment.expiresAt': 1 });
orderSchema.index({ 'deliveryPartner.id': 1, status: 1 });
orderSchema.index({ createdAt: -1 });
```
- Ensures sub-10ms query execution across 10,000+ orders, scaling customer order history and active rider queues.

### ☁️ Stateless Cloud Storage (Cloudinary CDN)
- All banner images, product photos, and category icons are processed through Cloudinary with automatic WebP/AVIF format transcoding.
- Zero local container disk dependency — enabling effortless auto-scaling and stateless deployments.

---

## 🛠 Tech Stack

| Domain | Technology | Purpose |
|---|---|---|
| **Frontend Web** | React 18, Vite | Component architecture, lightning fast HMR |
| **Routing** | React Router v6 | Single Page Application client-side routing |
| **Mobile Shell** | Capacitor v8 (Android) | Cross-platform native runtime wrapper |
| **Icons & Styling** | Lucide React, Pure CSS | Responsive mobile-first Blinkit styling |
| **Backend API** | Node.js, Express.js | High-throughput REST API layer |
| **Database** | MongoDB Atlas, Mongoose | Distributed NoSQL database with indexing |
| **Media CDN** | Cloudinary API | Cloud asset storage & auto-transcoding |
| **Payments** | Razorpay SDK (HMAC SHA-256) | Production-grade payment gateway |
| **Geolocation** | HTML5 Geolocation, Photon API | Real-time GPS & reverse geocoding |

---

## 📁 Project Structure

```
blinkit/
├── Progicart.apk                   # Customer Android App (Debug release)
├── Progicart-Rider.apk             # Rider Fleet Android App (Debug release)
│
├── backend/                        # Node.js Express Backend
│   ├── src/
│   │   ├── controllers/            # Business logic (orders, products, banners, riders)
│   │   ├── middleware/             # Auth (JWT), Rate limiters, Uploads
│   │   ├── models/                 # Mongoose schemas (Order, Product, Category, User)
│   │   ├── routes/                 # Express REST endpoints
│   │   ├── utils/                  # Rider assignment algorithm, Cloudinary helper
│   │   └── app.js                  # Express app setup & CORS configuration
│   ├── .env                        # Server environment variables
│   └── package.json
│
├── frontend/                       # React 18 + Vite Frontend
│   ├── android/                    # Capacitor Android Studio Project
│   │   ├── app/src/
│   │   │   ├── customer/           # Customer flavor assets & configs
│   │   │   ├── rider/              # Rider flavor assets, strings, package ID
│   │   │   └── main/               # Shared native Android code & icons
│   │   ├── build.gradle
│   │   └── gradlew.bat
│   ├── src/
│   │   ├── components/             # Navbar, CartDrawer, BottomNav, Modals
│   │   ├── context/                # Auth, Cart, Wishlist, Location state
│   │   ├── hooks/                  # useHardwareBackButton
│   │   ├── pages/                  # Home, Products, Checkout, Orders, Rider, Admin
│   │   ├── styles/                 # Mobile-first CSS stylesheets
│   │   ├── App.jsx                 # Dynamic flavor router & layout engine
│   │   └── main.jsx
│   ├── capacitor.config.json
│   ├── vite.config.js
│   └── package.json
└── README.md
```

---

## 💻 Local Development & Setup

### Prerequisites
- **Node.js:** v18.0.0 or higher
- **npm** or **yarn**
- **Android Studio & JDK 21:** Required only for compiling native Android APKs
- **MongoDB Atlas** account & **Cloudinary** account

---

### 1. Backend Setup
```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Start development server
npm run dev
# Server runs on http://localhost:5000
```

---

### 2. Frontend Setup
```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
# Web app runs on http://localhost:5173
```

---

## 📱 Building Android APKs

The project is pre-configured with two Android Product Flavors:
- **`customer`**: Builds `com.progicart.app`
- **`rider`**: Builds `com.progicart.rider`

```powershell
# 1. Build Vite web assets and sync to Capacitor
cd frontend
npm run build
npx cap sync android

# 2. Compile Customer App APK
cd android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat assembleCustomerDebug

# 3. Compile Rider Partner App APK
.\gradlew.bat assembleRiderDebug
```

Compiled APKs will be located at:
- `frontend/android/app/build/outputs/apk/customer/debug/app-customer-debug.apk`
- `frontend/android/app/build/outputs/apk/rider/debug/app-rider-debug.apk`

---

## 🔑 Environment Variables

### Backend (`backend/.env`)
```env
PORT=5000
NODE_ENV=production
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.z9m0r15.mongodb.net/ecommerce?retryWrites=true&w=majority
JWT_SECRET=your_super_strong_64_character_random_jwt_secret
FRONTEND_URL=https://your-frontend-domain.com
ALLOWED_ORIGINS=https://localhost,capacitor://localhost,http://localhost:5173

# Cloudinary CDN
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret

# Razorpay Payment Gateway
RAZORPAY_KEY_ID=rzp_test_or_live_key
RAZORPAY_KEY_SECRET=your_razorpay_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
```

### Frontend (`frontend/.env`)
```env
VITE_API_URL=https://quick-cart-qnz6.onrender.com/api
```

---

## 🛡️ Production Security Hardening

- **JWT Cryptographic Enforcement:** Throws fatal security exceptions at server startup if `JWT_SECRET` is missing; zero insecure string fallbacks.
- **Strict CORS Origin Allowlist:** Rejects untrusted external domain origins while whitelisting native Capacitor shells (`https://localhost`, `capacitor://localhost`).
- **Granular Rate Limiters:**
  - `authLimiter`: 10 auth requests / 15 minutes per IP.
  - `orderCheckoutLimiter`: 30 checkout requests / 15 minutes per IP.
  - `webhookLimiter`: Dedicated rate limiter for Razorpay server callbacks.
- **HMAC SHA-256 Webhook Verification:** Verifies payload signatures using `crypto.timingSafeEqual` against timing attacks.

---

## 📄 License
This project is proprietary and built for production hyper-local delivery operations.

---

<div align="center">
  <b>Built with ❤️ by Vivang Mishra</b>
</div>
