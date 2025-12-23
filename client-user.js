const http = require('http');

function getValutes() {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/getValutes',
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            
            res.on('data', (chunk) => {data += chunk});
            
            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    resolve(result);
                } catch (e) {
                    reject(new Error('ошибка парсинга: ' + e.message));
                }
            });
        });

        req.on('error', (err) => {reject(err)});

        req.end();
    });
}

function getValute(code, fromDate, toDate) {
    return new Promise((resolve, reject) => {
        const path = `/getValute?code=${encodeURIComponent(code)}&fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(toDate)}`;
        
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: path,
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            
            res.on('data', (chunk) => {data += chunk});
            
            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    resolve(result);
                } catch (e) {
                    reject(new Error('ошибка парсинга: ' + e.message));
                }
            });
        });

        req.on('error', (err) => {reject(err);});

        req.end();
    });
}

async function test() {
    console.log('тест драйв\n');
    
    try {
        console.log('получение всех валют');
        const valutes = await getValutes();
        console.log(`найдено ${valutes.length} валют`);
        console.log('первые 3 валюты:');
        valutes.slice(0, 3).forEach(v => {
            console.log(`   - ${v.name} (${v.code}): ${v.value}`);
        });
        
        console.log('\nполучение динамики курса...');
        if (valutes.length > 0) {
            const firstValute = valutes[0];
            const dynamics = await getValute(
                firstValute.code,
                '2024-03-01',
                '2024-03-10'
            );
            console.log(`динамика для ${firstValute.name} (${firstValute.code}):`);
            console.log(`найдено ${dynamics.length} записей`);
            if (dynamics.length > 0) {
                dynamics.slice(0, 3).forEach(d => {
                    console.log(`   - ${d.date}: ${d.value}`);
                });
            }
        }
        
    } catch (error) {
        console.error('ошибка:', error.message);
    }
}

test();