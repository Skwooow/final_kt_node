const soap = require('soap');
const express = require('express');
const { DOMParser } = require('xmldom');
const app = express();
app.use(express.text({ type: '*/*' }));
app.use(express.json());

const CBR_WSDL = 'https://www.cbr.ru/DailyInfoWebServ/DailyInfo.asmx?WSDL';
const PORT = 3000;

let cbrClient = null;

console.log('Создание клиента для ЦБ РФ...');
soap.createClient(CBR_WSDL, (err, client) => {
    if (err) {
        console.error('Ошибка создания клиента:', err);
        process.exit(1);
    }
    cbrClient = client;
    console.log('клиент создан');
});

function formatDateForCBR(dateStr) {
    try {
        let date;
        if (dateStr.includes('.')) {
            const parts = dateStr.split('.');
            date = new Date(parts[2], parts[1] - 1, parts[0]);
        } else {
            date = new Date(dateStr);
        }
        return date.toISOString().split('.')[0]; // - миллисекунды
    } catch (e) {
        return new Date().toISOString().split('.')[0];
    }
}

app.get('/getValutes', async (req, res) => {
    if (!cbrClient) {
        return res.status(500).json({ error: 'клиент не инициализирован' });
    }

    try {
        const today = new Date();
        const dateStr = today.toISOString().split('T')[0];
        
        console.log(`запрос курсов на дату: ${dateStr}`);
        
        const cursResult = await new Promise((resolve, reject) => {
            cbrClient.GetCursOnDateXML({ On_date: formatDateForCBR(dateStr) }, (err, result) => {
                if (err) {
                    console.error('ошибка GetCursOnDateXML:', err);
                    reject(err);
                } else {
                    resolve(result);
                }
            });
        });

        const valutesResult = await new Promise((resolve, reject) => {
            cbrClient.EnumValutesXML({ Seld: false }, (err, result) => {
                if (err) {
                    console.error('ошибка EnumValutesXML:', err);
                    reject(err);
                } else {resolve(result)}
            });
        });

        const parser = new DOMParser();
        const cursDoc = parser.parseFromString(cursResult.GetCursOnDateXMLResult, 'text/xml');
        const valutesDoc = parser.parseFromString(valutesResult.EnumValutesXMLResult, 'text/xml');
        
        const valuteMap = {};
        const valuteNodes = valutesDoc.getElementsByTagName('Valute');
        
        for (let i = 0; i < valuteNodes.length; i++) {
            const node = valuteNodes[i];
            const code = node.getElementsByTagName('Vcode')[0]?.textContent;
            const name = node.getElementsByTagName('Vname')[0]?.textContent;
            if (code && name) { valuteMap[code.trim()] = name.trim() }
        }

        const result = [];
        const valuteCursNodes = cursDoc.getElementsByTagName('ValuteCurs');
        
        for (let i = 0; i < valuteCursNodes.length; i++) {
            const node = valuteCursNodes[i];
            const code = node.getElementsByTagName('Vcode')[0]?.textContent?.trim();
            const value = node.getElementsByTagName('Vcurs')[0]?.textContent;
            
            if (code && valuteMap[code]) {
                result.push({
                    code: code,
                    name: valuteMap[code],
                    value: parseFloat(value)
                });
            }
        }

        console.log(`найдено ${result.length} валют`);
        res.json(result);

    } catch (error) {
        console.error('ошибка:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/getValute', async (req, res) => {
    if (!cbrClient) { return res.status(500).json({ error: 'клиент не инициализирован' }) }

    try {
        const { code, fromDate, toDate } = req.query;
        
        if (!code || !fromDate || !toDate) {
            return res.status(400).json({ 
                error: 'не указаны обязательные параметры: code, fromDate, toDate' 
            });
        }

        console.log(`запрос динамики для ${code} с ${fromDate} по ${toDate}`);
        
        const result = await new Promise((resolve, reject) => {
            cbrClient.GetCursDynamicXML({
                FromDate: formatDateForCBR(fromDate),
                ToDate: formatDateForCBR(toDate),
                ValutaCode: code
            }, (err, result) => {
                if (err) {
                    console.error('ошибка GetCursDynamicXML:', err);
                    reject(err);
                } else { resolve(result) }
            });
        });

        const parser = new DOMParser();
        const resultDoc = parser.parseFromString(result.GetCursDynamicXMLResult, 'text/xml');
        const valuteDataNodes = resultDoc.getElementsByTagName('ValuteData');
        
        const valuteData = [];
        for (let i = 0; i < valuteDataNodes.length; i++) {
            const node = valuteDataNodes[i];
            const date = node.getElementsByTagName('CursDate')[0]?.textContent;
            const value = node.getElementsByTagName('Vcurs')[0]?.textContent;
            
            if (date && value) {
                const dateObj = new Date(date);
                const formattedDate = dateObj.toLocaleDateString('ru-RU');
                
                valuteData.push({
                    date: formattedDate,
                    value: parseFloat(value)
                });
            }
        }

        console.log(`Найдено ${valuteData.length} записей`);
        res.json(valuteData);

    } catch (error) {
        console.error('Ошибка:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/', (req, res) => {
    res.send(`
        <h1>прокси-сервер ЦБ РФ</h1>
        <p>доступные эндпоинты:</p>
        <ul>
            <li><a href="/getValutes">GET /getValutes</a> - все валюты на сегодня</li>
            <li>GET /getValute?code=R01010&fromDate=2024-03-01&toDate=2024-03-15 - динамика валюты</li>
        </ul>
    `);
});

app.listen(PORT, () => { console.log(`сервер запущен на http://localhost:${PORT}`) });