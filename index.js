export default function Crumbware(server, URL, customConsole) {
    const __server = server;
    this.__server = __server;
    const __console = customConsole || console;
    const __normalHandlers = [];
    const __errorHandlers = [];
    
    this.listen = (port, host) => __server.listen(port, host);

    this.use = function(route, ...handlers) {
        for (const handler of handlers) {
            if (2 === handler.length) {
                __normalHandlers.push({handler, route});
            }
            else if (3 === handler.length) {
                __errorHandlers.push({handler, route});
            }
            else {
                throw new Error('Handlers must have 2 or 3 parameters.');
            }
        }
    };

    __server.on('request', async (req, res) => {
        let chain = [];
        let isErrorChain = false;
        let lastError = null;
        let parsedURL = null;

        // if no error handlers have been defined, inject one that sets status 500
        if (__errorHandlers.length === 0) {
            this.use(null, ($, _, res) => {
                res.statusCode = 500;
            });
        }

        // inject a first request handler that validates the URL;
        // if URL throws it gets handled by the chain normally
        chain = [{
            route: null,
            handler: (req, _) => {
                parsedURL = new URL(req.url, `http://${req.headers.host}`);
            }
        }].concat(__normalHandlers);

        for (let i = 0; i < chain.length; i++) {
            try {
                const middleware = chain[i];
                if (
                    middleware.route === null
                    ||
                    typeof(middleware.route) === 'string' && middleware.route === parsedURL.pathname
                    ||
                    middleware.route instanceof RegExp && middleware.route.test(parsedURL.pathname)
                    ||
                    middleware.route instanceof Function && !!middleware.route(parsedURL, req, res)
                ) {
                    const params = [req, res];
                    if (isErrorChain) {
                        params.unshift(lastError);
                    }
                    await middleware.handler(...params);
                    if (res.writableEnded) {
                        break;
                    }
                }
            }
            catch (e) {
                __console.error(e);
                lastError = e;
                if (!isErrorChain) {
                    isErrorChain = true;
                    chain = __errorHandlers;
                    i = -1;
                    continue;
                }
            }
        }

        if (!res.writableEnded) {
            res.end();
        }
    });

}
