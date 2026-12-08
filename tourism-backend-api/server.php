<?php

/*
 * Router for `php artisan serve` (Laravel picks this file over its bundled copy).
 *
 * Identical to vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php,
 * except the access-log write cannot leak into responses. If the terminal that
 * started `artisan serve` closes, the `php -S` child keeps running with a dead
 * stdout; the stock router then emits a "Broken pipe" notice into every response
 * body, which corrupts the JSON the frontends receive.
 */

$publicPath = getcwd();

$uri = urldecode(
    parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? ''
);

if ($uri !== '/' && file_exists($publicPath.$uri)) {
    return false;
}

$formattedDateTime = date('D M j H:i:s Y');

$requestMethod = $_SERVER['REQUEST_METHOD'];
$remoteAddress = $_SERVER['REMOTE_ADDR'].':'.$_SERVER['REMOTE_PORT'];

@file_put_contents('php://stdout', "[$formattedDateTime] $remoteAddress [$requestMethod] URI: $uri\n");

require_once $publicPath.'/index.php';
