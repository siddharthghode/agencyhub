pipeline {
    agent any

    options {
        timestamps()
        timeout(time: 45, unit: 'MINUTES')
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    triggers {
        pollSCM('H/5 * * * *')
    }

    parameters {
        booleanParam(
            name: 'PUSH_TO_GHCR',
            defaultValue: false,
            description: 'Push built images to ghcr.io (requires agencyhub-ghcr-creds credential).'
        )
        string(
            name: 'GHCR_OWNER',
            defaultValue: 'siddharthghode',
            description: 'GitHub Container Registry namespace when PUSH_TO_GHCR is enabled.'
        )
    }

    environment {
        DOCKER_BUILDKIT = '1'
        CI_NET = "cloudnotify-ci-net-${env.BUILD_NUMBER}"
        CI_DB_CONTAINER = "cloudnotify-ci-db-${env.BUILD_NUMBER}"
        CI_REDIS_CONTAINER = "cloudnotify-ci-redis-${env.BUILD_NUMBER}"
        CI_VENV_VOL = "cloudnotify-ci-venv-${env.BUILD_NUMBER}"
        CI_PYTHON_IMAGE = 'python:3.12-slim'
        CI_NODE_IMAGE = 'node:22-alpine'
        CI_POSTGRES_IMAGE = 'postgres:16-alpine'
        CI_REDIS_IMAGE = 'redis:7-alpine'
        DEPLOY_APPROVERS = 'siddharthghode'
    }

    stages {
        stage('Checkout') {
            options {
                timeout(time: 5, unit: 'MINUTES')
            }
            steps {
                checkout scm
                script {
                    env.GIT_COMMIT = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim()
                    env.GIT_BRANCH_NAME = sh(script: 'git rev-parse --abbrev-ref HEAD', returnStdout: true).trim()
                }
                echo "Checked out ${env.GIT_COMMIT} (tag ${env.IMAGE_TAG}, ref ${env.GIT_BRANCH_NAME})"
            }
        }

        stage('Backend Dependency Installation') {
            options {
                timeout(time: 10, unit: 'MINUTES')
            }
            steps {
                sh "docker volume create ${env.CI_VENV_VOL} >/dev/null"
                script {
                    runBackendContainer(
                        '',
                        '''
                        apt-get update && apt-get install -y --no-install-recommends build-essential libpq-dev >/dev/null
                        python -m venv /opt/ci-venv
                        /opt/ci-venv/bin/pip install --no-cache-dir --upgrade pip >/dev/null
                        /opt/ci-venv/bin/pip install --no-cache-dir -r requirements/development.txt >/dev/null
                        '''
                    )
                }
            }
        }

        stage('Django System Checks & Lint') {
            options {
                timeout(time: 5, unit: 'MINUTES')
            }
            steps {
                script {
                    runBackendContainer(
                        '',
                        '''
                        /opt/ci-venv/bin/python manage.py check
                        /opt/ci-venv/bin/ruff check .
                        /opt/ci-venv/bin/ruff format --check .
                        '''
                    )
                }
            }
        }

        stage('Automated Backend Tests') {
            options {
                timeout(time: 10, unit: 'MINUTES')
            }
            steps {
                sh """
                    set +x
                    docker network create "${env.CI_NET}" >/dev/null
                    CI_DB_PASS="\$(dd if=/dev/urandom bs=48 count=1 2>/dev/null | base64 | tr -dc 'A-Za-z0-9' | cut -c1-24)"
                    umask 077
                    cat > "${WORKSPACE}/.ci-db.env" <<EOF
POSTGRES_DB=cloudnotify_test
POSTGRES_USER=cloudnotify_ci
POSTGRES_PASSWORD=\${CI_DB_PASS}
POSTGRES_HOST=${env.CI_DB_CONTAINER}
POSTGRES_PORT=5432
CELERY_BROKER_URL=redis://${env.CI_REDIS_CONTAINER}:6379/0
CELERY_RESULT_BACKEND=redis://${env.CI_REDIS_CONTAINER}:6379/1
REDIS_CACHE_URL=redis://${env.CI_REDIS_CONTAINER}:6379/2
CHANNEL_REDIS_URL=redis://${env.CI_REDIS_CONTAINER}:6379/3
EOF
                    docker run -d --name "${env.CI_DB_CONTAINER}" \\
                        --network "${env.CI_NET}" \\
                        --env-file "${WORKSPACE}/.ci-db.env" \\
                        "${env.CI_POSTGRES_IMAGE}" >/dev/null
                    docker run -d --name "${env.CI_REDIS_CONTAINER}" \\
                        --network "${env.CI_NET}" \\
                        "${env.CI_REDIS_IMAGE}" >/dev/null
                    for i in \$(seq 1 20); do
                        if docker exec "${env.CI_DB_CONTAINER}" pg_isready -U cloudnotify_ci -d cloudnotify_test >/dev/null 2>&1; then
                            break
                        fi
                        sleep 2
                    done
                    docker exec "${env.CI_DB_CONTAINER}" pg_isready -U cloudnotify_ci -d cloudnotify_test
                    docker exec "${env.CI_REDIS_CONTAINER}" redis-cli ping
                """
                script {
                    runBackendContainer(
                        "--network ${env.CI_NET} --env-file ${WORKSPACE}/.ci-db.env",
                        '''
                        /opt/ci-venv/bin/pytest --cov=apps --cov=common --cov=config --cov-report=term-missing
                        '''
                    )
                }
            }
            post {
                always {
                    sh """
                        rm -f "${WORKSPACE}/.ci-db.env"
                        docker rm -f "${env.CI_DB_CONTAINER}" "${env.CI_REDIS_CONTAINER}" >/dev/null 2>&1 || true
                        docker network rm "${env.CI_NET}" >/dev/null 2>&1 || true
                    """
                }
            }
        }

        stage('Frontend Dependency Installation') {
            options {
                timeout(time: 10, unit: 'MINUTES')
            }
            steps {
                script {
                    runFrontendContainer('npm ci --no-audit --no-fund')
                }
            }
        }

        stage('Frontend Lint & Tests') {
            options {
                timeout(time: 5, unit: 'MINUTES')
            }
            steps {
                script {
                    runFrontendContainer('npm run lint && npm test')
                }
            }
        }

        stage('Frontend Production Build') {
            options {
                timeout(time: 10, unit: 'MINUTES')
            }
            steps {
                script {
                    runFrontendContainer('npm run build')
                }
            }
        }

        stage('Docker Image Build & Tag') {
            options {
                timeout(time: 15, unit: 'MINUTES')
            }
            steps {
                sh """
                    set -eu
                    docker build -t "cloudnotify-backend:${env.IMAGE_TAG}" -t "cloudnotify-backend:latest" ./backend
                    docker build --build-arg VITE_API_BASE_URL=/api -t "cloudnotify-frontend:${env.IMAGE_TAG}" -t "cloudnotify-frontend:latest" ./frontend
                    docker build -t "cloudnotify-nginx:${env.IMAGE_TAG}" -t "cloudnotify-nginx:latest" ./nginx
                    docker build -t "cloudnotify-caddy:${env.IMAGE_TAG}" -t "cloudnotify-caddy:latest" ./caddy

                    # Ensure no .env secrets were baked into image layers.
                    docker run --rm --entrypoint sh "cloudnotify-backend:${env.IMAGE_TAG}" -c 'test ! -f /app/.env'
                    docker run --rm --entrypoint sh "cloudnotify-frontend:${env.IMAGE_TAG}" -c 'test ! -f /usr/share/nginx/html/.env'
                """
            }
        }

        stage('Registry Push') {
            when {
                expression { return params.PUSH_TO_GHCR }
            }
            options {
                timeout(time: 10, unit: 'MINUTES')
            }
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'agencyhub-ghcr-creds',
                        usernameVariable: 'GHCR_USER',
                        passwordVariable: 'GHCR_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x
                        echo "${GHCR_TOKEN}" | docker login ghcr.io -u "${GHCR_USER}" --password-stdin
                        for svc in backend frontend nginx; do
                            SRC="cloudnotify-${svc}:${IMAGE_TAG}"
                            DST="ghcr.io/${GHCR_OWNER}/cloudnotify-${svc}:${IMAGE_TAG}"
                            docker tag "${SRC}" "${DST}"
                            docker push "${DST}"
                        done
                        docker logout ghcr.io >/dev/null 2>&1 || true
                    '''
                }
            }
        }

        stage('Deployment Approval') {
            options {
                timeout(time: 30, unit: 'MINUTES')
            }
            steps {
                input(
                    message: "Approve deployment of CloudNotify commit ${env.IMAGE_TAG} (${env.GIT_COMMIT}) to EC2?",
                    ok: 'Deploy to EC2',
                    submitter: "${env.DEPLOY_APPROVERS}"
                )
            }
        }

        stage('Deploy to EC2 (Rollout & Migrations)') {
            options {
                timeout(time: 15, unit: 'MINUTES')
            }
            steps {
                withCredentials([
                    sshUserPrivateKey(
                        credentialsId: 'agencyhub-ec2-ssh',
                        keyFileVariable: 'EC2_SSH_KEY',
                        usernameVariable: 'EC2_SSH_USER'
                    ),
                    string(credentialsId: 'agencyhub-ec2-host', variable: 'EC2_HOST')
                ]) {
                    sh '''
                        set +x
                        set -eu
                        ssh -i "${EC2_SSH_KEY}" \
                            -o BatchMode=yes \
                            -o StrictHostKeyChecking=accept-new \
                            -o ConnectTimeout=20 \
                            "${EC2_SSH_USER}@${EC2_HOST}" \
                            "cd /home/ubuntu/cloudnotify && git fetch --prune origin && git checkout --detach '${GIT_COMMIT}' && bash scripts/deploy.sh '${GIT_COMMIT}'"
                    '''
                }
            }
        }

        stage('Health Check & Deployment Verification') {
            options {
                timeout(time: 5, unit: 'MINUTES')
            }
            steps {
                withCredentials([
                    sshUserPrivateKey(
                        credentialsId: 'agencyhub-ec2-ssh',
                        keyFileVariable: 'EC2_SSH_KEY',
                        usernameVariable: 'EC2_SSH_USER'
                    ),
                    string(credentialsId: 'agencyhub-ec2-host', variable: 'EC2_HOST')
                ]) {
                    sh '''
                        set +x
                        set -eu
                        for i in $(seq 1 10); do
                            NGINX_STATUS=$(curl -sS "http://${EC2_HOST}/nginx-health" || true)
                            API_JSON=$(curl -sS "http://${EC2_HOST}/api/health/" || true)
                            FRONT_CODE=$(curl -sS -o /dev/null -w "%{http_code}" "http://${EC2_HOST}/" || true)
                            if [ "${NGINX_STATUS}" = "healthy" ] \
                               && echo "${API_JSON}" | grep -q '"status":"healthy"' \
                               && echo "${API_JSON}" | grep -q '"database":"connected"' \
                               && echo "${API_JSON}" | grep -q '"redis":"connected"' \
                               && [ "${FRONT_CODE}" = "200" ]; then
                                echo "Verified Nginx=healthy, Frontend=200, API=${API_JSON}"
                                break
                            fi
                            if [ "${i}" = "10" ]; then
                                echo "Health check failed after retries: NGINX=${NGINX_STATUS} FRONT=${FRONT_CODE} API=${API_JSON}" >&2
                                exit 1
                            fi
                            sleep 3
                        done

                        ssh -i "${EC2_SSH_KEY}" \
                            -o BatchMode=yes \
                            -o StrictHostKeyChecking=accept-new \
                            -o ConnectTimeout=20 \
                            "${EC2_SSH_USER}@${EC2_HOST}" \
                            "cd /home/ubuntu/cloudnotify && bash scripts/manage.sh ps"
                    '''
                }
            }
        }
    }

    post {
        always {
            sh """
                rm -f "${WORKSPACE}/.ci-db.env"
                docker rm -f "${env.CI_DB_CONTAINER}" "${env.CI_REDIS_CONTAINER}" >/dev/null 2>&1 || true
                docker network rm "${env.CI_NET}" >/dev/null 2>&1 || true
                docker volume rm "${env.CI_VENV_VOL}" >/dev/null 2>&1 || true
            """
        }
    }
}

String workspaceMountArgs() {
    if (fileExists('/.dockerenv')) {
        String containerId = sh(script: 'hostname', returnStdout: true).trim()
        return "--volumes-from ${containerId}"
    }
    return "-v ${WORKSPACE}:${WORKSPACE}"
}

void runBackendContainer(String extraArgs, String shellCmd) {
    String mountArgs = workspaceMountArgs()
    sh """
        docker run --rm ${mountArgs} \\
            -v "${env.CI_VENV_VOL}:/opt/ci-venv" \\
            ${extraArgs} \\
            -w "${WORKSPACE}/backend" \\
            "${env.CI_PYTHON_IMAGE}" \\
            sh -ec '${shellCmd.replace("'", "'\"'\"'")}'
    """
}

void runFrontendContainer(String shellCmd) {
    String mountArgs = workspaceMountArgs()
    sh """
        docker run --rm ${mountArgs} \\
            -u "\$(id -u):\$(id -g)" \\
            -e HOME=/tmp \\
            -w "${WORKSPACE}/frontend" \\
            "${env.CI_NODE_IMAGE}" \\
            sh -ec '${shellCmd.replace("'", "'\"'\"'")}'
    """
}
