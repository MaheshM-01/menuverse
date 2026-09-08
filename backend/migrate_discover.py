import psycopg2

conn = psycopg2.connect(
    dbname="restaurant_ai_db",
    user="postgres",
    password="mahe",
    host="localhost",
    port=5432,
)
cur = conn.cursor()

# Add new columns
migrations = [
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION",
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION",
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS address VARCHAR(500)",
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS avg_rating DOUBLE PRECISION DEFAULT 0.0",
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS total_reviews INTEGER DEFAULT 0",
    "ALTER TABLE tenants ADD COLUMN IF NOT EXISTS cuisine_tags VARCHAR(300)",
]

for sql in migrations:
    cur.execute(sql)
    print(f"  OK: {sql.split('IF NOT EXISTS ')[-1]}")

conn.commit()
print("\nMigration completed!")

# Seed sample data for existing tenants
cur.execute("SELECT id, name, slug FROM tenants")
tenants = cur.fetchall()
print(f"\nFound {len(tenants)} tenants. Seeding geolocation data...")

# Sample coordinates for Indian cities (varied locations for map demo)
seed_data = [
    # (slug_pattern, lat, lon, address, avg_rating, total_reviews, cuisine_tags)
    ("grand-palace", 9.9252, 78.1198, "Anna Street, 6th, Aruppukottai Rd, 4th St, Madurai, Tamil Nadu 625001", 4.5, 128, "North Indian, Chinese, BBQ, Biryani"),
    ("hot-chill", 9.9312, 78.1240, "12B East Main Rd, Meenakshi Nagar, Madurai, Tamil Nadu 625009", 4.2, 85, "South Indian, Tandoori, Seafood"),
    ("chaat", 13.0827, 80.2707, "45 Mount Road, T. Nagar, Chennai, Tamil Nadu 600017", 4.7, 312, "Street Food, Chaat, North Indian"),
    ("mecca", 12.9716, 77.5946, "Commercial Street, Bangalore, Karnataka 560001", 4.3, 67, "Arabian, Mandi, Biryani, BBQ"),
    ("spice", 10.7905, 78.7047, "Srirangam Main Road, Trichy, Tamil Nadu 620006", 4.0, 45, "Chettinad, South Indian, Dosa"),
    ("royal", 11.0168, 76.9558, "RS Puram, Coimbatore, Tamil Nadu 641002", 4.6, 198, "Multi-cuisine, Continental, Chinese"),
    ("paradise", 17.3850, 78.4867, "Paradise Circle, Secunderabad, Hyderabad, Telangana 500003", 4.8, 523, "Hyderabadi Biryani, Mughlai, Kebabs"),
    ("saravana", 13.0604, 80.2496, "Pondy Bazaar, T. Nagar, Chennai, Tamil Nadu 600017", 4.1, 267, "South Indian, Vegetarian, Thali"),
]

for tenant_id, name, slug in tenants:
    matched = False
    for pattern, lat, lon, address, rating, reviews, tags in seed_data:
        if pattern.lower() in slug.lower():
            cur.execute(
                """UPDATE tenants SET latitude=%s, longitude=%s, address=%s,
                   avg_rating=%s, total_reviews=%s, cuisine_tags=%s WHERE id=%s""",
                (lat, lon, address, rating, reviews, tags, tenant_id),
            )
            print(f"  Seeded: {name} -> ({lat}, {lon}) rating={rating}")
            matched = True
            break
    if not matched:
        # Default: Madurai with slight offset for variety
        import random
        lat = 9.9252 + random.uniform(-0.05, 0.05)
        lon = 78.1198 + random.uniform(-0.05, 0.05)
        cur.execute(
            """UPDATE tenants SET latitude=%s, longitude=%s, address=%s,
               avg_rating=%s, total_reviews=%s, cuisine_tags=%s WHERE id=%s""",
            (lat, lon, "Madurai, Tamil Nadu", 4.0, 20, "Multi-cuisine, Indian", tenant_id),
        )
        print(f"  Seeded (default): {name} -> ({lat:.4f}, {lon:.4f})")

conn.commit()
print("\nSeeding completed!")
conn.close()
