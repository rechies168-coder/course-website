// test.js
const request = require('supertest');
const app = require('./server'); // Ваш Express app
const mongoose = require('mongoose');

describe('🚀 Базовые тесты платформы курсов', () => {
  let server;
  let token;
  let userId;

  // Запуск сервера перед тестами
  beforeAll(async () => {
    server = app.listen(3002);
    console.log('Тестовый сервер запущен на порту 3002');
  });

  // Остановка сервера после тестов
  afterAll(async () => {
    await server.close();
    await mongoose.connection.close();
    console.log('Тестовый сервер остановлен');
  });

  test('1. Главная страница загружается', async () => {
    const response = await request(app).get('/');
    expect(response.status).toBe(200);
    expect(response.text).toContain('EduPlatform');
  });

  test('2. API статус работает', async () => {
    const response = await request(app).get('/api/status');
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('status', 'ok');
  });

  test('3. Регистрация нового пользователя', async () => {
    const userData = {
      email: `test${Date.now()}@example.com`,
      password: 'password123',
      username: `testuser${Date.now()}`,
      fullName: 'Test User'
    };

    const response = await request(app)
      .post('/api/auth/register')
      .send(userData);

    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty('token');
    expect(response.body.user).toHaveProperty('email', userData.email);
    expect(response.body.user).toHaveProperty('username', userData.username);
    
    token = response.body.token;
    userId = response.body.user.id;
  });

  test('4. Вход существующего пользователя', async () => {
    const loginData = {
      email: 'admin@example.com', // Используем существующего админа
      password: 'admin123'
    };

    const response = await request(app)
      .post('/api/auth/login')
      .send(loginData);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('token');
    expect(response.body.user).toHaveProperty('email', loginData.email);
  });

  test('5. Получение профиля пользователя', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toHaveProperty('email');
    expect(response.body.user).toHaveProperty('username');
  });

  test('6. Получение списка курсов', async () => {
    const response = await request(app)
      .get('/api/courses');

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('courses');
    expect(Array.isArray(response.body.courses)).toBe(true);
  });

  test('7. Создание нового курса', async () => {
    const courseData = {
      title: 'Тестовый курс',
      description: 'Описание тестового курса',
      content: 'Содержание курса',
      category: 'programming',
      tags: 'тест, программирование'
    };

    const response = await request(app)
      .post('/api/courses')
      .set('Authorization', `Bearer ${token}`)
      .field('title', courseData.title)
      .field('description', courseData.description)
      .field('content', courseData.content)
      .field('category', courseData.category)
      .field('tags', courseData.tags);

    expect(response.status).toBe(201);
    expect(response.body.course).toHaveProperty('title', courseData.title);
  });

  test('8. Получение одного курса', async () => {
    // Сначала создаем курс
    const courseData = {
      title: 'Курс для получения',
      description: 'Описание',
      content: 'Контент',
      category: 'design'
    };

    const createResponse = await request(app)
      .post('/api/courses')
      .set('Authorization', `Bearer ${token}`)
      .send(courseData);

    const courseId = createResponse.body.course._id;

    // Получаем созданный курс
    const response = await request(app)
      .get(`/api/courses/${courseId}`);

    expect(response.status).toBe(200);
    expect(response.body.course).toHaveProperty('title', courseData.title);
  });
});

// Простые тесты функций
console.log('\n🧪 Проверка функций:');

// Проверка хеширования пароля
const bcrypt = require('bcryptjs');
const password = 'test123';
bcrypt.hash(password, 10, (err, hash) => {
  if (!err) {
    console.log('✅ bcrypt.hash работает');
    bcrypt.compare(password, hash, (err, result) => {
      if (result) console.log('✅ bcrypt.compare работает');
    });
  }
});

// Проверка JWT
const jwt = require('jsonwebtoken');
const secret = 'test-secret';
const token = jwt.sign({ userId: '123' }, secret, { expiresIn: '1h' });
const decoded = jwt.verify(token, secret);
if (decoded.userId === '123') console.log('✅ JWT работает');