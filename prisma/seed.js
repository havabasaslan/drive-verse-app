const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Seeding database...');

    // Create admin user seed data
    const adminPassword = await bcrypt.hash('Admin123!', 12);
    const admin = await prisma.user.upsert({
        where: { email: 'admin@driveverse.com' },
        update: {},
        create: {
            email: 'admin@driveverse.com',
            password: adminPassword,
            firstName: 'Admin',
            lastName: 'DriveVerse',
            birthDate: new Date('1985-01-15'),
            licenseCategory: 'B',
            role: 'ADMIN',
            virtualBalance: 1000000,
            profileComplete: true,
        },
    });
    console.log(`✅ Admin user created: ${admin.email}`);

    // Create sample customer seed data
    const customerPassword = await bcrypt.hash('Customer123!', 12);
    const customer = await prisma.user.upsert({
        where: { email: 'john@example.com' },
        update: {},
        create: {
            email: 'john@example.com',
            password: customerPassword,
            firstName: 'John',
            lastName: 'Doe',
            birthDate: new Date('1995-06-20'),
            licenseCategory: 'B',
            role: 'CUSTOMER',
            virtualBalance: 1000000,
            profileComplete: true,
        },
    });
    console.log(`✅ Customer user created: ${customer.email}`);

    // Create vehicles seed data
    const vehicles = [
        // ECONOMY
        { brand: 'Toyota', model: 'Yaris', year: 2023, transmission: 'MANUAL', category: 'ECONOMY', dailyRate: 35, plateNumber: 'DV-1001', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/toyotayaris.jpg' },
        { brand: 'Fiat', model: '500', year: 2023, transmission: 'MANUAL', category: 'ECONOMY', dailyRate: 30, plateNumber: 'DV-1002', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/fiat500.jpg' },
        { brand: 'Hyundai', model: 'i20', year: 2024, transmission: 'AUTOMATIC', category: 'ECONOMY', dailyRate: 40, plateNumber: 'DV-1003', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/i20.jpg' },
        // COMFORT
        { brand: 'Volkswagen', model: 'Passat', year: 2024, transmission: 'AUTOMATIC', category: 'COMFORT', dailyRate: 65, plateNumber: 'DV-2001', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/passat.jpg' },
        { brand: 'Toyota', model: 'Camry', year: 2024, transmission: 'AUTOMATIC', category: 'COMFORT', dailyRate: 70, plateNumber: 'DV-2002', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/toyotacambry.jpg' },
        { brand: 'Skoda', model: 'Superb', year: 2023, transmission: 'AUTOMATIC', category: 'COMFORT', dailyRate: 60, plateNumber: 'DV-2003', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/superb.jpg' },
        // SUV
        { brand: 'Toyota', model: 'RAV4', year: 2024, transmission: 'AUTOMATIC', category: 'SUV', dailyRate: 85, plateNumber: 'DV-3001', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/toyotarav4.jpg' },
        { brand: 'Hyundai', model: 'Tucson', year: 2024, transmission: 'AUTOMATIC', category: 'SUV', dailyRate: 80, plateNumber: 'DV-3002', requiredLicense: 'B', minAge: 18, imageUrl: '/uploads/vehicles/tucson.jpg' },
        { brand: 'Jeep', model: 'Compass', year: 2023, transmission: 'AUTOMATIC', category: 'SUV', dailyRate: 90, plateNumber: 'DV-3003', requiredLicense: 'B', minAge: 21, imageUrl: '/uploads/vehicles/jeep.jpg' },
        // LUXURY
        { brand: 'BMW', model: '5 Series', year: 2024, transmission: 'AUTOMATIC', category: 'LUXURY', dailyRate: 150, plateNumber: 'DV-4001', requiredLicense: 'BE', minAge: 25, imageUrl: '/uploads/vehicles/bmw.jpg' },
        { brand: 'Mercedes', model: 'E-Class', year: 2024, transmission: 'AUTOMATIC', category: 'LUXURY', dailyRate: 160, plateNumber: 'DV-4002', requiredLicense: 'BE', minAge: 25, imageUrl: '/uploads/vehicles/mercedes.jpg' },
        { brand: 'Audi', model: 'A6', year: 2024, transmission: 'AUTOMATIC', category: 'LUXURY', dailyRate: 155, plateNumber: 'DV-4003', requiredLicense: 'BE', minAge: 25, imageUrl: '/uploads/vehicles/audi.jpg' },
        // SPORT
        { brand: 'Ford', model: 'Mustang', year: 2024, transmission: 'AUTOMATIC', category: 'SPORT', dailyRate: 200, plateNumber: 'DV-5001', requiredLicense: 'BE', minAge: 21, imageUrl: '/uploads/vehicles/mustang.jpg' },
        { brand: 'Chevrolet', model: 'Camaro', year: 2024, transmission: 'MANUAL', category: 'SPORT', dailyRate: 190, plateNumber: 'DV-5002', requiredLicense: 'BE', minAge: 21, imageUrl: '/uploads/vehicles/camaro.jpg' },
        { brand: 'Porsche', model: '911', year: 2024, transmission: 'AUTOMATIC', category: 'SPORT', dailyRate: 350, plateNumber: 'DV-5003', requiredLicense: 'BE', minAge: 25, imageUrl: '/uploads/vehicles/porsche.jpg' },
    ];

    for (const vehicle of vehicles) {
        await prisma.vehicle.upsert({
            where: { plateNumber: vehicle.plateNumber },
            update: {},
            create: vehicle,
        });
    }
    console.log(`✅ ${vehicles.length} vehicles created`);

    console.log('🎉 Seeding completed!');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
