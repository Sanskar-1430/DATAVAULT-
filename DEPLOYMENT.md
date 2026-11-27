# Deploy DataVault to Google Cloud

Cloud Run serves the static app and a public HTTPS health endpoint. Cloud Build runs the unit tests, builds the container, and pushes a tagged image to Artifact Registry before deploying it. Cloud Monitoring can check **/healthz** without interacting with the document workspace. The configuration requires an authorized, billing-enabled Google Cloud project.

## Set up the project

Run these PowerShell commands from the repository root with an authenticated Google Cloud CLI. **asia-south1** is the project default and can be changed by using the same region throughout.

~~~powershell
$ProjectId = 'YOUR_PROJECT_ID'
$Region = 'asia-south1'
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com monitoring.googleapis.com logging.googleapis.com --project=$ProjectId
gcloud artifacts repositories create datavault --repository-format=docker --location=$Region --project=$ProjectId
gcloud builds get-default-service-account --region=$Region --project=$ProjectId
~~~

Grant the build service account **Artifact Registry Writer** on the repository, **Cloud Run Admin** and **Logs Writer** in the project, and **Service Account User** on the runtime service account used by Cloud Run. The caller also needs permission to submit Cloud Build jobs and upload source. The Cloud Run project must permit unauthenticated access for the demonstration. [Cloud Build permissions and deployment](https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run), [Cloud Run public access](https://docs.cloud.google.com/run/docs/securing/managing-access).

## Build and verify the deployment

~~~powershell
gcloud builds submit --config=cloudbuild.yaml --region=$Region --project=$ProjectId --substitutions="_REGION=$Region"
$AppUrl = gcloud run services describe datavault --region=$Region --project=$ProjectId --format='value(status.url)'
curl.exe --fail --silent --show-error --include "$AppUrl/healthz"
gcloud artifacts docker images list "$Region-docker.pkg.dev/$ProjectId/datavault/datavault" --include-tags --project=$ProjectId
~~~

Record the successful Cloud Build ID, the deployed Cloud Run URL, and the Artifact Registry image tag. Open the app over HTTPS, confirm the Infrastructure screen reports **Serving this page**, and run the synthetic sample through an export. The Cloud Build source context only includes allowlisted project files.

## Set up availability monitoring

~~~powershell
pwsh -File ./deploy/monitoring.ps1 -ProjectId $ProjectId -Region $Region
~~~

The script resolves the Cloud Run URL, verifies **/healthz**, and creates or reuses an HTTPS uptime check. Open its details in Cloud Monitoring and wait for successful probe data to verify that the integration is live. [Cloud Monitoring public uptime checks](https://docs.cloud.google.com/monitoring/uptime-checks).

The GitHub workflow runs unit tests, the production build, and Chromium tests. To deploy on a branch update, connect the repository in Cloud Build and configure that branch to use **cloudbuild.yaml**. [Cloud Build triggers for Cloud Run](https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run#continuous-deployment).
