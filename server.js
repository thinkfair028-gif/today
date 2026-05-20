const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const port = Number(process.env.PORT || 4175);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
};

const FTC_LOCATION = "세종 공정거래위원회";

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);

  if (requestUrl.pathname === "/api/restaurants") {
    await handleRestaurantSearch(requestUrl, res);
    return;
  }

  serveStatic(requestUrl.pathname, res);
});

function serveStatic(pathname, res) {
  let urlPath = decodeURIComponent(pathname);
  if (urlPath === "/") urlPath = "/index.html";

  const fullPath = path.resolve(root, `.${urlPath}`);
  if (!fullPath.startsWith(root)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(fullPath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    res.writeHead(200, {
      "Content-Type": types[path.extname(fullPath)] || "application/octet-stream",
    });
    res.end(data);
  });
}

async function handleRestaurantSearch(requestUrl, res) {
  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    sendJson(res, 503, {
      message:
        "실제 네이버 지도 식당을 보려면 NAVER_CLIENT_ID와 NAVER_CLIENT_SECRET을 설정한 뒤 server.js로 실행해주세요.",
    });
    return;
  }

  const exclude = requestUrl.searchParams.get("exclude") || "";
  const queryParts = [FTC_LOCATION, "주차 룸 식당"];
  if (exclude.trim()) queryParts.push(`${exclude} 제외`);
  const query = queryParts.join(" ");

  try {
    const naverData = await fetchNaverLocalSearch(query, clientId, clientSecret);
    const restaurants = naverData.items
      .filter((item) => item.category && item.category.includes("음식점"))
      .slice(0, 5)
      .map((item, index) => toRestaurant(item, index, query));

    sendJson(res, 200, {
      source: "네이버 지역검색 API",
      query,
      restaurants,
    });
  } catch (error) {
    sendJson(res, 502, {
      message: `네이버 지도 데이터를 가져오지 못했습니다: ${error.message}`,
    });
  }
}

function fetchNaverLocalSearch(query, clientId, clientSecret) {
  const params = new URLSearchParams({
    query,
    display: "10",
    start: "1",
    sort: "comment",
  });

  const options = {
    hostname: "openapi.naver.com",
    path: `/v1/search/local.json?${params.toString()}`,
    method: "GET",
    headers: {
      "X-Naver-Client-Id": clientId,
      "X-Naver-Client-Secret": clientSecret,
    },
  };

  return new Promise((resolve, reject) => {
    const request = https.request(options, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        let data;
        try {
          data = JSON.parse(body);
        } catch {
          reject(new Error("응답을 해석하지 못했습니다."));
          return;
        }

        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error(data.errorMessage || `HTTP ${response.statusCode}`));
          return;
        }

        resolve(data);
      });
    });

    request.on("error", reject);
    request.end();
  });
}

function toRestaurant(item, index, query) {
  const name = stripHtml(item.title);
  const roadAddress = stripHtml(item.roadAddress);
  const address = stripHtml(item.address);
  const category = stripHtml(item.category);
  const naverUrl = `https://map.naver.com/p/search/${encodeURIComponent(`${name} ${roadAddress || address}`)}`;

  return {
    id: `${index}-${item.mapx}-${item.mapy}`,
    name,
    category,
    phone: item.telephone || "",
    roadAddress,
    address,
    mapx: item.mapx,
    mapy: item.mapy,
    naverUrl,
    evidence: `검색어 "${query}"로 네이버 지역검색 API에서 받은 실제 결과입니다. 주차 가능 여부, 룸 보유 여부, 예약 가능 시간은 네이버 지도 상세에서 최종 확인해야 합니다.`,
  };
}

function stripHtml(value) {
  return String(value || "").replace(/<[^>]*>/g, "");
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(JSON.stringify(payload));
}

server.listen(port, "127.0.0.1", () => {
  console.log(`식당 예약 자동화 도구: http://127.0.0.1:${port}`);
});
